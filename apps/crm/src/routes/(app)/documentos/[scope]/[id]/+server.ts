import {apiFetch} from '$lib/server/api';
import type {RequestHandler} from './$types';
export const POST: RequestHandler = async event => {
  if (event.params.scope !== 'sale') return new Response(null, {status: 404});
  const form = await event.request.formData();
  const files = form.getAll('documents').filter((file): file is File => typeof file !== 'string');
  if (!files.length || files.length > 5 || files.some(file => !file.size || file.size > 4194304) ||
      files.reduce((total, file) => total + file.size, 0) > 8388608)
    return Response.json({error: 'Escolha até cinco ficheiros, até 4 MB por ficheiro e 8 MB por envio.'}, {status: 400});
  const documents = await Promise.all(files.map(async file => ({
    name: file.name, data: Buffer.from(await file.arrayBuffer()).toString('base64'),
  })));
  return apiFetch(event, '/api/sales/files/sale/' + encodeURIComponent(event.params.id), {
    method: 'POST', body: JSON.stringify({documents}),
  });
};
export const GET:RequestHandler=async event=>{
  const {scope,id}=event.params;
  if(!['sale','vehicle','download','print'].includes(scope))return new Response(null,{status:404});
  const response=await apiFetch(event,'/api/sales/files/'+(scope==='print'?'download':scope)+'/'+encodeURIComponent(id));
  const headers=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
  headers.set('Content-Type',response.headers.get('content-type')??'application/octet-stream');
  const disposition=response.headers.get('content-disposition');
  if(disposition){
    headers.set('Content-Disposition',scope==='print'?disposition.replace(/^attachment/,'inline'):disposition);
    headers.set('Content-Security-Policy',"sandbox allow-modals; default-src 'none'");
  }
  return new Response(response.body,{status:response.status,headers});
};
