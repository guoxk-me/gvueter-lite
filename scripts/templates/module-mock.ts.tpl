import { http, HttpResponse } from 'msw/http';
import { inputSchema, updateSchema, type ModuleRecord } from '@/api/__NAME__/contracts';
import { accessSessionServer } from '../auth/mock-store';

// AI modified: keep disposable records separate per signed-in user.
__OWNERS__
const directory = new Map<string, Map<string, ModuleRecord>>();
function fail(status: number, code: string) {
  return HttpResponse.json({ code, message: code }, { status });
}
export const handlers = [
  http.all('/api/__NAME__/:id?', async ({request, params: route}) => {
    const session = await accessSessionServer(state=>state.session);
    if(!session || session.expiresAt<=Date.now()) return fail(401,'UNAUTHORIZED');
    if(request.headers.get('X-Auth-Context')!==session.authContext) return fail(409,'AUTH_CONTEXT_MISMATCH');
    const user=session.user;
    const action=__ACTION__;
    if(!action||session.mustChangePassword || (!user.isSuperAdmin && !user.permissions.some(grant=>grant.subject==='__SUBJECT__' && (grant.action==='manage'||grant.action===action)))) return fail(403,'FORBIDDEN');
    __OWNER_ID__
    let records=directory.get(user.id);
    if(!records){
      const seed:ModuleRecord={__SAMPLE__,id:crypto.randomUUID()__OWNER__};
      records=new Map([[seed.id,seed]]);
      directory.set(user.id,records);
    }
    const id=typeof route.id==='string'?route.id:'';
    const record=records.get(id);
    if(id&&!record)return fail(404,'RECORD_NOT_FOUND');
    if(request.method==='GET'){
      if(record)return HttpResponse.json({data:record});
      const params=new URL(request.url).searchParams;
      const page=Math.max(1,Number(params.get('page'))||1);
      const size=Math.max(1,Number(params.get('pageSize'))||10);
      __ROWS_DECL__ rows=[...records.values()];
      __MATCH__
      return HttpResponse.json({data:{records:rows.slice((page-1)*size,page*size),total:rows.length}});
    }
    if(request.method==='DELETE' && record) return HttpResponse.json({data:{deleted:records.delete(id)}});
    if((request.method==='POST' && !id)||(request.method==='PATCH' && record)){
      const body=await request.json().catch(()=>null);
      // AI modified: validate only editable fields and preserve the rest of the saved record.
      if(record){
        const changes=updateSchema.safeParse(body);
        if(!changes.success)return fail(400,'VALIDATION_FAILED');
        const saved={...record,...changes.data};
        records.set(record.id,saved);
        return HttpResponse.json({data:saved});
      }
      const draft=inputSchema.safeParse(body);
      if(!draft.success)return fail(400,'VALIDATION_FAILED');
      const saved={...draft.data,id:id||crypto.randomUUID()__OWNER__};
      records.set(saved.id,saved);
      return HttpResponse.json({data:saved});
    }
    return fail(405,'METHOD_NOT_ALLOWED');
  }),
];
