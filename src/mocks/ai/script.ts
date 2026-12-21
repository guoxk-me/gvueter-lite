import { z } from 'zod';
import type { AiRun, AiStep, Turn } from '@/api/ai/contracts';
import { createClientId } from '@/utils';

const roles = z.object({
  records: z.array(
    z.object({ id: z.string(), name: z.string(), code: z.string(), isSystem: z.boolean() }),
  ),
});
const users = z.object({
  total: z.number(),
  records: z.array(
    z.object({
      username: z.string(),
      displayName: z.string(),
      roleId: z.string(),
      roleName: z.string(),
    }),
  ),
});

// AI modified: plan with the same permission-filtered tools and saved results as a model would use.
export function demoTurn(run: AiRun, turn: Turn) {
  const en = turn.language === 'en-US';
  const previous = run.steps.at(-1);
  const goal = run.goal;
  const has = (name: string) => turn.tools.some((tool) => tool.name === name);
  const answer = (text: string) => ({ text, calls: [] as AiStep[] });
  function call(name: string, args: Record<string, unknown>, text = '') {
    const tool = turn.tools.find((entry) => entry.name === name);
    if (!tool) return answer(en ? 'Tool unavailable.' : '当前账号没有可用工具。');
    const step: AiStep = {
      callId: createClientId(),
      toolName: name,
      risk: tool.risk,
      arguments: args,
      status: 'pending',
    };
    return { text, calls: [step] };
  }
  const latestSteps = run.steps.slice().reverse();
  const saved = (name: string) =>
    latestSteps.find((step) => step.toolName === name)?.resultSummary?.payload;
  if (previous?.status === 'failed')
    return answer(
      en ? 'The tool failed. Check your access and retry.' : '这一步未能完成，请检查权限后重试。',
    );
  const revision = String(
    latestSteps.find((step) => step.status === 'rejected')?.resultSummary?.reason ?? '',
  );
  if (previous?.status === 'rejected' && !revision)
    return answer(en ? 'Cancelled. No account was created.' : '已拒绝，未创建账号。');
  const reference = goal.match(/#([\da-f-]{36})/i)?.[1];
  if (reference && !previous) return call('ai_get_run', { runId: reference });
  if (!reference && /历史|上次|以前|last time|previous task/i.test(goal)) {
    if (!previous) return call('ai_search_history', { limit: 5 });
    const tasks = z.array(z.object({ title: z.string() })).parse(saved('ai_search_history'));
    return answer(
      tasks.length
        ? tasks.map((task) => '- ' + task.title).join('\n')
        : en
          ? 'No earlier tasks.'
          : '还没有历史任务。',
    );
  }
  if (/删除|重置|密码|授权|赋权|delete|password|grant/i.test(goal))
    return answer(
      en
        ? 'This action is unavailable in the assistant.'
        : '助手不执行删除、改密或授权操作，请在管理页面手动处理。',
    );
  // Generated, permission-filtered list tools can be tried by module name in the offline demo.
  const moduleTool = turn.tools.find(
    (tool) =>
      tool.risk === 'read' &&
      tool.name.startsWith('gvueter_list_') &&
      !['gvueter_list_users', 'gvueter_list_roles'].includes(tool.name) &&
      goal.toLowerCase().includes(tool.name.slice('gvueter_list_'.length).replaceAll('_', '-')),
  );
  if (moduleTool) {
    if (!saved(moduleTool.name)) return call(moduleTool.name, {});
    const { total } = z.object({ total: z.number() }).parse(saved(moduleTool.name));
    return answer(en ? 'Found **' + total + '** records.' : '共查到 **' + total + '** 条记录。');
  }
  if (/起草|准备|新建|新增|创建|draft|create/i.test(goal)) {
    if (!has('gvueter_prepare_user'))
      return answer(
        en
          ? 'Switch to Execute to prepare a draft.'
          : '只读模式不会准备账号草稿，请切换到执行模式。',
      );
    if (previous?.toolName === 'gvueter_prepare_user' && previous.status === 'succeeded')
      return answer(
        en
          ? 'The draft is ready. Open the form to review and save it. No account has been created.'
          : '草稿已准备好。请打开新增表单核对并保存，当前还没有创建账号。',
      );
    const username =
      revision.match(/[a-z][\w-]*\.[\w.-]+/i)?.[0] ??
      goal.match(/(?:用户名|账号|登录名)[为是：:\s]*([a-z][\w.-]*)/i)?.[1] ??
      goal.match(/\(([a-z][\w.-]*)\)/i)?.[1];
    const displayName =
      goal.match(/叫([\u4e00-\u9fff]{1,10})的(?:新)?账号/)?.[1] ??
      goal.match(/(?:为|给)([\u4e00-\u9fff]{1,10}?)(?:起草|准备|创建|新建|新增|的账号)/)?.[1] ??
      goal.match(/for ([a-z ]+) \(/i)?.[1];
    if (!username || !displayName || !/林微|lin[ .]wei/i.test(goal))
      return answer(
        en
          ? 'Try the sample draft with Lin Wei, a new name and a username.'
          : '试试“参考林微的角色，为张三起草账号 zhang.san”。',
      );
    if (!saved('gvueter_list_users') || previous?.status === 'rejected')
      return call('gvueter_list_users', { keyword: 'lin.wei' });
    const records = users.parse(saved('gvueter_list_users')).records;
    if (records.some((user) => user.username.toLowerCase() === username.toLowerCase()))
      return answer(en ? 'The username is taken.' : '用户名已存在，请换一个用户名。');
    const source = records.find((user) => user.username === 'lin.wei');
    if (source && previous?.arguments.keyword !== username) {
      if (!saved('gvueter_list_roles'))
        return call('gvueter_list_roles', { keyword: source.roleName });
      return call('gvueter_list_users', { keyword: username });
    }
    const matches = roles.safeParse(saved('gvueter_list_roles'));
    const role = matches.success && matches.data.records.length === 1 && matches.data.records[0];
    if (!role || role.isSystem)
      return answer(en ? 'No eligible role found.' : '未找到唯一可用的普通角色。');
    return call(
      'gvueter_prepare_user',
      { username, displayName, roleId: role.id, roleName: role.name },
      en
        ? 'Check the proposed username and role. This will only prepare a draft.'
        : '已核对林微的角色和新用户名。请确认下面的草稿，保存前不会创建账号。',
    );
  }
  if (/业务专员|operator|已启用|active users|用户列表|用户数量|多少.*用户/i.test(goal)) {
    if (!saved('gvueter_list_roles')) return call('gvueter_list_roles', { keyword: 'operator' });
    const role = roles
      .parse(saved('gvueter_list_roles'))
      .records.find((entry) => entry.code === 'operator');
    if (!role) return answer(en ? 'Role not found.' : '未找到业务专员角色。');
    const filters = {
      roleId: /业务专员|operator/i.test(goal) ? role.id : undefined,
      enabledOnly: /已启用|active/i.test(goal),
    };
    if (!saved('gvueter_list_users')) return call('gvueter_list_users', filters);
    const directory = users.parse(saved('gvueter_list_users'));
    const show = /筛选|打开|show|open/i.test(goal);
    if (show && !saved('gvueter_filter_users')) return call('gvueter_filter_users', filters);
    const names = directory.records
      .slice(0, 5)
      .map((user) => user.displayName)
      .join(en ? ', ' : '、');
    return answer(
      (en
        ? 'Found **' + directory.total + '** matching accounts.'
        : '共找到 **' + directory.total + '** 个符合条件的账号。') +
        (names ? '\n\n' + (en ? 'Matches include ' : '匹配用户 · ') + names : '') +
        (show
          ? en
            ? '\n\nFilters applied. Close the assistant to view the list.'
            : '\n\n已在用户管理中应用筛选条件，关闭助手即可查看列表。'
          : ''),
    );
  }
  if (/角色|roles/i.test(goal) && !/打开|open/i.test(goal)) {
    if (!previous) return call('gvueter_list_roles', {});
    return answer(
      roles
        .parse(saved('gvueter_list_roles'))
        .records.map((role) => '- ' + role.name)
        .join('\n') || (en ? 'No roles.' : '没有匹配的角色。'),
    );
  }
  if (/打开|open /i.test(goal)) {
    if (!previous)
      return call('gvueter_navigate_to_page', {
        name: /角色|role/i.test(goal)
          ? 'roles'
          : /个人|profile/i.test(goal)
            ? 'profile'
            : /首页|home/i.test(goal)
              ? 'home'
              : 'users',
      });
    return answer(en ? 'Page opened.' : '已打开页面。');
  }
  return answer(
    en
      ? 'Try filtering users, viewing roles or drafting a new account.'
      : '可以试试筛选已启用的业务专员、查看角色，或参考林微的角色起草新账号。',
  );
}
