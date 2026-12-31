import { describe, expect, it } from 'vitest';
import type { SaleListResponse } from '$lib/server/sales';
import { movementPage, movementParameters } from './movement';

describe('sales behind a dashboard selection', () => {
  it('keeps queries inside the selected calendar bucket and uses only active sales', () => {
    expect(movementParameters('2024-02', null, null)).toEqual({
      dateFrom:'2024-02-01',dateTo:'2024-02-29',page:1,pageSize:6,
      sortBy:'saleDate',sortDir:'desc',state:'ACTIVE',thumbnails:'1',
    });
    expect(movementParameters('2026-03-29','4','realProfit')).toMatchObject({
      dateFrom:'2026-03-29',dateTo:'2026-03-29',page:4,sortBy:'realProfit',
    });
    expect(movementParameters('2026-10-25','1','salePrice')).toMatchObject({
      dateFrom:'2026-10-25',dateTo:'2026-10-25',sortBy:'salePrice',
    });
  });
  it('rejects invalid dates, sort orders and pagination',()=>{
    for(const key of [null,'','2026','2026-2','2026-00','2026-02-29','2026-04-31','2026-01-00','2026-13','2026-02-28T15:00Z'])
      expect(movementParameters(key, null, null)).toBeUndefined();
    for(const page of ['0','00','-1','1.5','2e3','1abc','10000'])
      expect(movementParameters('2026-12', page, null)).toBeUndefined();
    expect(movementParameters('2026-12', null, 'customer')).toBeUndefined();
  });
  it('returns only the breakdown, links and photography needed by the dashboard',()=>{
    const source={
      id:'sale',saleDate:'2026-06-05T00:00:00.000Z',salePrice:'12200.00',purchasePrice:'10400.00',
      vatAmount:'100.00',expensesTotal:'700.00',commission:'0',realProfit:'1000',marginPct:8.2,
      customer:{id:'customer-id',name:'private-name',nif:'private-tax-id'},
      vehicle:{id:'v',brand:'BMW',model:'320d',year:2013,thumbnailOriginalUrl:'photo',vin:'private-vin',licensePlate:'private-plate'}
    };
    const filtered=movementPage({items:[source],page:2,total:9,totalPages:2} as SaleListResponse);
    expect(filtered).toEqual({items:[{
      id:'sale',day:'2026-06-05',price:'12200.00',purchase:'10400.00',tax:'100.00',
      costs:'700.00',commission:'0',profit:'1000',margin:8.2,
      car:{id:'v',brand:'BMW',model:'320d',year:2013,thumbnail:'photo',original:'photo'}
    }],page:2,total:9,totalPages:2});
  });
});
