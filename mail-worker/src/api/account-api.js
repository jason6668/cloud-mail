import app from '../hono/hono';
import accountService from '../service/account-service';
import result from '../model/result';
import userContext from '../security/user-context';

app.get('/account/list', async (c) => {
	const list = await accountService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(list));
});

app.delete('/account/delete', async (c) => {
	await accountService.delete(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.post('/account/add', async (c) => {
	const account = await accountService.add(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(account));
});

app.post('/account/batchAdd', async (c) => {
	const list = await accountService.batchAdd(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(list));
});

app.put('/account/setName', async (c) => {
	await accountService.setName(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.put('/account/setAllReceive', async (c) => {
	await accountService.setAllReceive(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.put('/account/setRemark', async (c)=>{ await accountService.setRemark(c, await c.req.json(), userContext.getUserId(c)); return c.json(result.ok()); });
app.get('/account/exportData', async (c)=> c.json(result.ok(await accountService.exportData(c, userContext.getUserId(c)))));
app.get('/account/inactive', async (c)=> c.json(result.ok(await accountService.inactive(c, c.req.query(), userContext.getUserId(c)))));
app.post('/account/batchDelete', async (c)=> c.json(result.ok(await accountService.batchDelete(c, await c.req.json(), userContext.getUserId(c)))));
