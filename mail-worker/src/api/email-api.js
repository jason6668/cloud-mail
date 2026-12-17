import app from '../hono/hono';
import emailService from '../service/email-service';
import result from '../model/result';
import userContext from '../security/user-context';
import attService from '../service/att-service';

app.get('/email/list', async (c) => {
	const data = await emailService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.get('/email/latest', async (c) => {
	const list = await emailService.latest(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(list));
});

app.delete('/email/delete', async (c) => {
	await emailService.delete(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.get('/email/attList', async (c) => {
	const attList = await attService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(attList));
});

app.post('/email/send', async (c) => {
	const email = await emailService.send(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(email));
});

app.put('/email/read', async (c) => {
	await emailService.read(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})


app.get('/email/search', async (c)=> c.json(result.ok(await emailService.search(c,c.req.query(),userContext.getUserId(c)))));
app.get('/email/notifyState', async (c)=> c.json(result.ok(await emailService.notifyState(c,userContext.getUserId(c)))));

app.get('/email/prefs', async (c)=> c.json(result.ok(await emailService.prefs(c,userContext.getUserId(c)))));
app.put('/email/prefs', async (c)=> c.json(result.ok(await emailService.savePrefs(c,await c.req.json(),userContext.getUserId(c)))));
app.put('/email/batchReadState', async (c)=> c.json(result.ok(await emailService.batchReadState(c,await c.req.json(),userContext.getUserId(c)))));
app.get('/email/stats', async (c)=> c.json(result.ok(await emailService.stats(c,userContext.getUserId(c)))));
app.get('/email/exportEml', async (c)=> c.json(result.ok(await emailService.exportEml(c,c.req.query(),userContext.getUserId(c)))));
