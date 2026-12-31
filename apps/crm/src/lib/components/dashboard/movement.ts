import type { SaleListItem, SaleListResponse } from '$lib/server/sales';
import { bucketQuery } from './performance';

// Only a month or a day selected on the chart. The server builds every other
// list filter itself, including the state, page size and order.
export function movementParameters(date:string|null,page:string|null,order:string|null) {
  if(!date || !/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.test(date))return;
  const first=date.length===7?date+'-01':date;
  if(new Date(first+'T00:00:00Z').toISOString().slice(0,10)!==first)return;
  if (page!==null && !/^[1-9]\d{0,3}$/.test(page))return;
  const sortBy=order??'saleDate';
  if(sortBy!=='saleDate'&&sortBy!=='salePrice'&&sortBy!=='realProfit')return;
  const params=new URLSearchParams(bucketQuery(date));
  return {
    dateFrom:params.get('dateFrom')!,
    dateTo:params.get('dateTo')!,
    page:Number(page??'1'),
    pageSize:6,
    sortBy,sortDir:'desc',
    state:'ACTIVE',thumbnails:'1',
  } as const;
}

function publicFields(sale:SaleListItem){
  const v=sale.vehicle;
  return {id:sale.id,day:sale.saleDate.slice(0,10),price:sale.salePrice,profit:sale.realProfit,
    purchase:sale.purchasePrice,costs:sale.expensesTotal,tax:sale.vatAmount,commission:sale.commission,margin:sale.marginPct,
    car:{id:v.id,brand:v.brand,model:v.model,year:v.year,thumbnail:v.thumbnailUrl??v.thumbnailOriginalUrl??null,original:v.thumbnailOriginalUrl??null}
  };
}

export function movementPage({items,total,page,totalPages}:SaleListResponse){
  return {items:items.map(publicFields),total,page,totalPages};
}
export type SaleMovements=ReturnType<typeof movementPage>;
