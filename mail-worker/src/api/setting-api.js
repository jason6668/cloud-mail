import app from '../hono/hono';
import result from '../model/result';
import settingService from '../service/setting-service';
import cfDomainService from '../service/cf-domain-service';

app.put('/setting/set', async (c) => {
	await settingService.set(c, await c.req.json());
	return c.json(result.ok());
});

app.get('/setting/query', async (c) => {
	const setting = await settingService.get(c);
	return c.json(result.ok(setting));
});

app.get('/setting/websiteConfig', async (c) => {
	const setting = await settingService.websiteConfig(c);
	return c.json(result.ok(setting));
})

app.put('/setting/setBackground', async (c) => {
	const key = await settingService.setBackground(c, await c.req.json());
	return c.json(result.ok(key));
});

app.delete('/setting/deleteBackground', async (c) => {
	await settingService.deleteBackground(c);
	return c.json(result.ok());
});


app.get('/setting/cfDomain/status', async (c) => c.json(result.ok(await cfDomainService.status(c))));
app.put('/setting/cfDomain/token', async (c) => c.json(result.ok(await cfDomainService.saveToken(c, await c.req.json()))));
app.delete('/setting/cfDomain/token', async (c) => c.json(result.ok(await cfDomainService.clearToken(c))));
app.get('/setting/cfDomain/scan', async (c) => c.json(result.ok(await cfDomainService.scan(c))));
app.post('/setting/cfDomain/onboard', async (c) => c.json(result.ok(await cfDomainService.onboard(c, await c.req.json()))));
