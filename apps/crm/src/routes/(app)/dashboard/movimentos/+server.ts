import { error,json, type RequestHandler } from '@sveltejs/kit';
import { apiJson, rethrowAuthError } from '$lib/server/api';
import { salesApi } from '$lib/server/sales';
import { movementPage, movementParameters } from '$lib/components/dashboard/movement';

export const GET:RequestHandler=async(event)=>{
  const query=event.url.searchParams;
  const filters=movementParameters(query.get('data'),query.get('pagina'),query.get('ordem'));
  if(!filters) error(400,'Período ou ordenação inválidos.');
  try {
    // Match the full dashboard guard, not just access to the sales list.
    const {user,access}=await apiJson<{user:{role:string};access:{dashboard:string}}>(event,'/api/me');
    if(user.role!=='ADMIN'||access.dashboard!=='full')error(403,'Sem acesso ao detalhe financeiro.');
    const page=await salesApi.list(event,filters);
    return json(movementPage(page),{headers:{'cache-control':'private, no-store'}});
  }catch(err){
    rethrowAuthError(err);
    throw err;
  }
};
