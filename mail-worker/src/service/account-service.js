import BizError from '../error/biz-error';
import verifyUtils from '../utils/verify-utils';
import emailUtils from '../utils/email-utils';
import userService from './user-service';
import emailService from './email-service';
import orm from '../entity/orm';
import account from '../entity/account';
import { and, asc, eq, gt, inArray, count, sql, ne } from 'drizzle-orm';
import { accountConst, isDel, settingConst } from '../const/entity-const';
import settingService from './setting-service';
import turnstileService from './turnstile-service';
import roleService from './role-service';
import { t } from '../i18n/i18n';
import verifyRecordService from './verify-record-service';

let colsEnsured=false;
const accountService = {
	async ensureCols(c){ if(colsEnsured) return; for(const sql of ["ALTER TABLE account ADD COLUMN remark TEXT NOT NULL DEFAULT ''","ALTER TABLE account ADD COLUMN group_name TEXT NOT NULL DEFAULT ''"]){ try{ await c.env.db.prepare(sql).run(); }catch(e){} } colsEnsured=true; },
	async setRemark(c,params,userId){ await this.ensureCols(c); const {accountId,remark,groupName}=params||{}; await orm(c).update(account).set({remark:String(remark||'').slice(0,60),groupName:String(groupName||'').slice(0,30)}).where(and(eq(account.userId,userId),eq(account.accountId,Number(accountId)))).run(); },
	async exportData(c,userId){ await this.ensureCols(c); return orm(c).select().from(account).where(and(eq(account.userId,userId),eq(account.isDel,isDel.NORMAL))).orderBy(asc(account.accountId)).all(); },
	async inactive(c,params,userId){ await this.ensureCols(c); const user=await userService.selectById(c,userId); if(!user||user.email!==c.env.admin) throw new BizError('只有管理员可以清理邮箱',403); const days=Math.min(3650,Math.max(1,Number(params.days)||90)); const rows=await c.env.db.prepare(`SELECT a.account_id accountId,a.email,a.remark,a.group_name groupName,a.create_time createTime,COUNT(e.email_id) mailCount,MAX(e.create_time) lastTime FROM account a LEFT JOIN email e ON e.account_id=a.account_id AND e.is_del=0 AND e.type=0 WHERE a.user_id=? AND a.is_del=0 AND a.email<>? GROUP BY a.account_id HAVING lastTime IS NULL OR lastTime < datetime('now',?) ORDER BY lastTime ASC`).bind(userId,c.env.admin,'-'+days+' days').all(); return rows.results||[]; },
	async batchDelete(c,params,userId){ const user=await userService.selectById(c,userId); if(!user||user.email!==c.env.admin) throw new BizError('只有管理员可以批量删除',403); const ids=(params.accountIds||[]).map(Number).filter(Boolean).slice(0,200); if(!ids.length) return {deleted:0}; const rows=await orm(c).select().from(account).where(and(eq(account.userId,userId),inArray(account.accountId,ids))).all(); const safe=rows.filter(r=>r.email!==c.env.admin&&r.email!==user.email).map(r=>r.accountId); if(safe.length) await orm(c).update(account).set({isDel:isDel.DELETE}).where(and(eq(account.userId,userId),inArray(account.accountId,safe))).run(); return {deleted:safe.length}; },

	async add(c, params, userId) {

		const { addEmailVerify, addEmail, manyEmail, addVerifyCount, minEmailPrefix, emailPrefixFilter } = await settingService.query(c);

		let { email, token } = params;


		if (!(addEmail === settingConst.addEmail.OPEN && manyEmail === settingConst.manyEmail.OPEN)) {
			throw new BizError(t('addAccountDisabled'));
		}


		if (!email) {
			throw new BizError(t('emptyEmail'));
		}

		if (!verifyUtils.isEmail(email)) {
			throw new BizError(t('notEmail'));
		}

		const setting = await settingService.query(c);

		if (!setting.domainList.includes('@' + emailUtils.getDomain(email))) {
			throw new BizError(t('notExistDomain'));
		}

		if (emailUtils.getName(email).length < minEmailPrefix) {
			throw new BizError(t('minEmailPrefix', { msg: minEmailPrefix }));
		}

		if (emailPrefixFilter.some(content => emailUtils.getName(email).includes(content))) {
			throw new BizError(t('banEmailPrefix'));
		}

		let accountRow = await this.selectByEmailIncludeDel(c, email);

		if (accountRow && accountRow.isDel === isDel.DELETE) {
			throw new BizError(t('isDelAccount'));
		}

		if (accountRow) {
			throw new BizError(t('isRegAccount'));
		}

		const userRow = await userService.selectById(c, userId);
		const roleRow = await roleService.selectById(c, userRow.type);

		if (userRow.email !== c.env.admin) {

			if (roleRow.accountCount > 0) {
				const userAccountCount = await accountService.countUserAccount(c, userId)
				if (userAccountCount >= roleRow.accountCount) throw new BizError(t('accountLimit'), 403);
			}

			if (!roleService.hasAvailDomainPerm(roleRow.availDomain, email)) {
				throw new BizError(t('noDomainPermAdd'), 403)
			}

		}

		let addVerifyOpen = false

		if (addEmailVerify === settingConst.addEmailVerify.OPEN) {
			addVerifyOpen = true
			await turnstileService.verify(c, token);
		}

		if (addEmailVerify === settingConst.addEmailVerify.COUNT) {
			addVerifyOpen = await verifyRecordService.isOpenAddVerify(c, addVerifyCount);
			if (addVerifyOpen) {
				await turnstileService.verify(c, token)
			}
		}


		accountRow = await orm(c).insert(account).values({ email: email, userId: userId, name: emailUtils.getName(email) }).returning().get();

		if (addEmailVerify === settingConst.addEmailVerify.COUNT && !addVerifyOpen) {
			const row = await verifyRecordService.increaseAddCount(c);
			addVerifyOpen = row.count >= addVerifyCount
		}

		accountRow.addVerifyOpen = addVerifyOpen
		return accountRow;
	},

	async batchAdd(c, params, userId) {
		const userRow = await userService.selectById(c, userId);
		if (!userRow || userRow.email !== c.env.admin) {
			throw new BizError('只有管理员可以批量生成邮箱', 403);
		}
		let { prefix, count, domain } = params || {};
		prefix = String(prefix || '').trim().toLowerCase();
		domain = String(domain || '').trim().toLowerCase().replace(/^@/, '');
		count = Number(count);
		if (!/^[a-z0-9][a-z0-9._-]*$/.test(prefix)) throw new BizError('前缀只能用小写字母、数字、点、下划线、短横线');
		if (!Number.isInteger(count) || count < 1 || count > 100) throw new BizError('数量须为 1-100');
		const setting = await settingService.query(c);
		if (!setting.domainList.includes('@' + domain)) throw new BizError(t('notExistDomain'));
		const created = [];
		const skipped = [];
		let n = 1;
		while (created.length < count && n <= count + 500) {
			const email = prefix + '-' + String(n).padStart(2, '0') + '@' + domain;
			n++;
			const exist = await this.selectByEmailIncludeDel(c, email);
			if (exist) { skipped.push(email); continue; }
			const row = await orm(c).insert(account).values({ email, userId, name: emailUtils.getName(email) }).returning().get();
			created.push(row.email);
		}
		return { created, skipped };
	},

	selectByEmailIncludeDel(c, email) {
		return orm(c).select().from(account).where(sql`${account.email} COLLATE NOCASE = ${email}`).get();
	},

	async list(c, params, userId) { await this.ensureCols(c);

		let { accountId, size } = params;

		accountId = Number(accountId);
		size = Number(size);

		if (size > 30) {
			size = 30;
		}

		if (!accountId) {
			accountId = 0;
		}
		return orm(c).select().from(account).where(
			and(
				eq(account.userId, userId),
				eq(account.isDel, isDel.NORMAL),
				gt(account.accountId, accountId)))
			.orderBy(asc(account.accountId))
			.limit(size)
			.all();
	},

	async delete(c, params, userId) {

		let { accountId } = params;

		const user = await userService.selectById(c, userId);
		const accountRow = await this.selectById(c, accountId);

		if (accountRow.email === user.email) {
			throw new BizError(t('delMyAccount'));
		}

		if (accountRow.userId !== user.userId) {
			throw new BizError(t('noUserAccount'));
		}

		await orm(c).update(account).set({ isDel: isDel.DELETE }).where(
			and(eq(account.userId, userId),
				eq(account.accountId, accountId)))
			.run();
	},

	selectById(c, accountId) {
		return orm(c).select().from(account).where(
			and(eq(account.accountId, accountId),
				eq(account.isDel, isDel.NORMAL)))
			.get();
	},

	async insert(c, params) {
		await orm(c).insert(account).values({ ...params }).returning();
	},

	async insertList(c, list) {
		await orm(c).insert(account).values(list).run();
	},

	async physicsDeleteByUserIds(c, userIds) {
		await emailService.physicsDeleteUserIds(c, userIds);
		await orm(c).delete(account).where(inArray(account.userId, userIds)).run();
	},

	async selectUserAccountCountList(c, userIds, del = isDel.NORMAL) {
		const result = await orm(c)
			.select({
				userId: account.userId,
				count: count(account.accountId)
			})
			.from(account)
			.where(and(
				inArray(account.userId, userIds),
				eq(account.isDel, del)
			))
			.groupBy(account.userId)
		return result;
	},

	async countUserAccount(c, userId) {
		const { num } = await orm(c).select({ num: count() }).from(account).where(and(eq(account.userId, userId), eq(account.isDel, isDel.NORMAL))).get();
		return num;
	},

	async restoreByEmail(c, email) {
		await orm(c).update(account).set({ isDel: isDel.NORMAL }).where(eq(account.email, email)).run();
	},

	async restoreByUserId(c, userId) {
		await orm(c).update(account).set({ isDel: isDel.NORMAL }).where(eq(account.userId, userId)).run();
	},

	async setName(c, params, userId) {
		const { name, accountId } = params
		if (name.length > 30) {
			throw new BizError(t('usernameLengthLimit'));
		}
		await orm(c).update(account).set({ name }).where(and(eq(account.userId, userId), eq(account.accountId, accountId))).run();
	},

	async allAccount(c, params) {

		let { userId, num, size } = params

		userId = Number(userId)

		num = Number(num)
		size = Number(size)

		if (size > 30) {
			size = 30;
		}

		num = (num - 1) * size;

		const userRow = await userService.selectByIdIncludeDel(c, userId);

		const list = await orm(c).select().from(account).where(and(eq(account.userId, userId), ne(account.email, userRow.email))).limit(size).offset(num);
		const { total } = await orm(c).select({ total: count() }).from(account).where(eq(account.userId, userId)).get();

		return { list, total }
	},

	async physicsDelete(c, params) {
		const { accountId } = params
		await emailService.physicsDeleteByAccountId(c, accountId)
		await orm(c).delete(account).where(eq(account.accountId, accountId)).run();
	},

	async setAllReceive(c, params, userId) {
		let a = null
		const { accountId } = params;
		const accountRow = await this.selectById(c, accountId);
		if (accountRow.userId !== userId) {
			return;
		}
		await orm(c).update(account).set({ allReceive: accountConst.allReceive.CLOSE }).where(eq(account.userId, userId)).run();
		await orm(c).update(account).set({ allReceive: accountRow.allReceive ? 0 : 1 }).where(eq(account.accountId, accountId)).run();
	}
};

export default accountService;
