import { createServer } from 'node:http';

// AI modified: only the provider is simulated. The draft must use a role actually returned by Nest.
export async function startSmokeModel() {
  const model = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += String(chunk);
    const { messages, response_format: responseFormat } = JSON.parse(body);
    if (responseFormat) {
      response.setHeader('Content-Type', 'application/json');
      response.end(
        JSON.stringify({
          choices: [
            {
              index: 0,
              finish_reason: 'stop',
              message: {
                role: 'assistant',
                content: JSON.stringify({
                  title: '准备账号',
                  summary: '草稿等待手动保存',
                  tags: ['草稿'],
                }),
              },
            },
          ],
        }),
      );
      return;
    }
    const replies = messages
      .filter((message) => message.role === 'tool')
      .map((message) => JSON.parse(message.content));
    if (
      replies.some((reply) => reply.status !== 'succeeded') ||
      body.includes('fixture-private-address@example.com')
    ) {
      response.writeHead(400).end();
      return;
    }
    const role = replies[0]?.output?.payload?.records?.[0];
    const calls = [];
    if (!replies.length) calls.push(['gvueter_list_roles', { keyword: 'ai_operator' }]);
    else if (replies.length === 1 && role?.code === 'ai_operator') {
      calls.push([
        'gvueter_prepare_user',
        { username: 'new.user', displayName: '新成员', roleId: role.id, roleName: role.name },
      ]);
    } else if (!replies[1]?.output?.payload?.manualSaveRequired) {
      response.writeHead(400).end();
      return;
    }
    const delta = calls.length
      ? {
          tool_calls: calls.map(([name, args], index) => ({
            index,
            id: 'call_' + name,
            type: 'function',
            function: { name, arguments: JSON.stringify(args) },
          })),
        }
      : { content: '草稿已就绪，请在表单中手动保存。' };
    const frame = {
      choices: [{ index: 0, delta, finish_reason: calls.length ? 'tool_calls' : 'stop' }],
      usage: { prompt_tokens: 50, completion_tokens: 20 },
    };
    response.setHeader('Content-Type', 'text/event-stream');
    response.end('data: ' + JSON.stringify(frame) + '\n\ndata: [DONE]\n\n');
  });
  await new Promise((resolve, reject) =>
    model.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  return model;
}
