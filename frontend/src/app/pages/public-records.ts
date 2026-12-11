import { Component, inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { Page } from '../core/data/api-contracts';
import { apiError } from '../core/data/api-errors';
import { UiLanguage } from '../core/ui-language';
import { Auth } from '../auth';
import { CsvExport } from '../core/data/csv-export';

export interface PublicSupplier { supplier_id: number; supplier_name: string; address: string | null; }
export interface PublicOrder {
  order_id: number; supplier_name: string; order_date: string;
  expected_delivery_date: string | null; status: string;
  items: { product_id: number; product_name: string; quantity: number }[];
}

@Injectable({providedIn: 'root'})
class PublicRecordsService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl.replace(/\/$/, '') + '/catalog/';
  suppliers(page: number) { return firstValueFrom(this.http.get<Page<PublicSupplier>>(this.base + 'suppliers/', {params: new HttpParams().set('page', page)})); }
  orders(page: number) { return firstValueFrom(this.http.get<Page<PublicOrder>>(this.base + 'orders/', {params: new HttpParams().set('page', page)})); }
}

@Component({selector: 'app-public-suppliers', imports: [RouterLink], template: `
<section class="preview-hero"><p class="eyebrow">Jedel.Group</p><h1>{{ text('Suppliers') }}</h1><p class="subtitle">{{ text('Browse supplier names and business addresses. Direct contact details are available after sign-in.') }}</p></section>
<p class="hint">{{ text('Public supplier view shows names and addresses. Email and phone remain private.') }}</p>
@if(!auth.user()) {<p><a class="button secondary" routerLink="/auth" [queryParams]="{mode:'register'}">{{ text('Create an account to prepare orders') }}</a></p>}
@if(loading()) {<p role="status">{{ text('Loading suppliers...') }}</p>}
@else if(error()) {<p class="error" role="alert">{{ text(error()) }} <button class="secondary" (click)="load()">{{ text('Retry') }}</button></p>}
@else {<p role="status">{{ text('{count} suppliers found.', {count: count()}) }}</p>@if(canExport()) {<button class="secondary" type="button" [disabled]="!rows().length" (click)="downloadCsv()">{{text('Export current page CSV')}}</button>}<div class="cards">@for(supplier of rows(); track supplier.supplier_id) {<article class="panel"><p class="eyebrow">{{ text('Supplier') }} #{{supplier.supplier_id}}</p><h2>{{supplier.supplier_name}}</h2><p>{{text('Address')}}: {{supplier.address || text('Address not provided')}}</p></article>} @empty {<p class="panel empty-state">{{ text('No suppliers are available.') }}</p>}</div>
<div class="actions"><button class="secondary" [disabled]="page() <= 1" (click)="change(-1)">{{text('Previous')}}</button><span>{{text('Page {page}',{page:page()})}}</span><button class="secondary" [disabled]="!next()" (click)="change(1)">{{text('Next')}}</button></div>}
`})
export class PublicSuppliersPage {
 readonly text=inject(UiLanguage).text; readonly auth=inject(Auth); private readonly service=inject(PublicRecordsService);
 private readonly csv=inject(CsvExport);
 readonly canExport=()=>!!(this.auth.user()?.capabilities.transition_orders||this.auth.user()?.capabilities.delete_records);
 readonly rows=signal<PublicSupplier[]>([]); readonly loading=signal(true); readonly error=signal(''); readonly count=signal(0); readonly page=signal(1); readonly next=signal(false);
 downloadCsv(){if(!this.canExport())return;this.csv.download('jedel-public-suppliers.csv',['Supplier ID','Supplier','Address'],this.rows().map(row=>[row.supplier_id,row.supplier_name,row.address]));}
 constructor(){void this.load();}
 async load(){this.loading.set(true);this.error.set('');try{const result=await this.service.suppliers(this.page());this.rows.set(result.results);this.count.set(result.count);this.next.set(!!result.next);}catch(e){this.error.set(apiError(e));}finally{this.loading.set(false);}}
 change(delta:number){this.page.update(page=>page+delta);void this.load();}
}

@Component({selector: 'app-public-orders', imports: [RouterLink], styles:[`.order-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr));gap:20px}.public-order-card{display:flex;flex-direction:column;gap:14px}.public-order-card h2{margin:0}.order-topline{display:flex;align-items:center;justify-content:space-between;gap:12px}.order-status{display:inline-flex;border-radius:999px;padding:5px 11px;background:var(--tint);color:var(--accent);font-weight:700;font-size:.85rem}.order-dates{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0}.order-dates div{padding:12px;border-radius:10px;background:var(--surface-subtle)}.order-dates dt{font-size:.82rem;color:var(--muted)}.order-dates dd{margin:4px 0 0;font-weight:600}.order-items{border-top:1px solid var(--line);padding-top:10px}.order-items h3{font-size:1rem}.order-items ul{list-style:none;padding:0;margin:0;display:grid;gap:8px}.order-items li{display:flex;justify-content:space-between;gap:12px;padding:9px 11px;border-radius:8px;background:var(--surface-subtle)}.order-items li span:last-child{font-weight:650;white-space:nowrap}`], template: `
<section class="preview-hero"><p class="eyebrow">Jedel.Group</p><h1>{{ text('Purchase orders') }}</h1><p class="subtitle">{{ text('Browse read-only order summaries. Creating or changing orders requires an account.') }}</p></section>
<p class="hint">{{ text('These read-only summaries show each supplier, order status, delivery dates and requested quantities. Prices and inventory remain private.') }}</p>
@if(!auth.user()) {<p><a class="button secondary" routerLink="/auth" [queryParams]="{mode:'register'}">{{ text('Create an account to prepare orders') }}</a></p>}
@if(loading()) {<p role="status">{{ text('Loading orders...') }}</p>}
@else if(error()) {<p class="error" role="alert">{{ text(error()) }} <button class="secondary" (click)="load()">{{ text('Retry') }}</button></p>}
@else {<p role="status">{{ text('{count} orders found.', {count: count()}) }}</p>@if(canExport()) {<button class="secondary" type="button" [disabled]="!rows().length" (click)="downloadCsv()">{{text('Export current page CSV')}}</button>}<div class="order-grid">@for(order of rows(); track order.order_id) {<article class="panel public-order-card"><div class="order-topline"><p class="eyebrow">{{text('Order')}} #{{order.order_id}}</p><span class="order-status">{{text(order.status)}}</span></div><h2>{{order.supplier_name}}</h2><dl class="order-dates"><div><dt>{{text('Order date')}}</dt><dd>{{order.order_date}}</dd></div><div><dt>{{text('Expected delivery')}}</dt><dd>{{order.expected_delivery_date || text('Not scheduled')}}</dd></div></dl><section class="order-items"><h3>{{text('Order items')}} · {{order.items.length}}</h3><ul>@for(item of order.items;track item.product_id){<li><span>{{item.product_name}}</span><span>{{item.quantity}} {{text('units')}}</span></li>}</ul></section></article>} @empty {<p class="panel empty-state">{{ text('No orders are available.') }}</p>}</div>
<div class="actions"><button class="secondary" [disabled]="page() <= 1" (click)="change(-1)">{{text('Previous')}}</button><span>{{text('Page {page}',{page:page()})}}</span><button class="secondary" [disabled]="!next()" (click)="change(1)">{{text('Next')}}</button></div>}
`})
export class PublicOrdersPage {
 readonly text=inject(UiLanguage).text; readonly auth=inject(Auth); private readonly service=inject(PublicRecordsService);
 private readonly csv=inject(CsvExport);
 readonly canExport=()=>!!(this.auth.user()?.capabilities.transition_orders||this.auth.user()?.capabilities.delete_records);
 readonly rows=signal<PublicOrder[]>([]); readonly loading=signal(true); readonly error=signal(''); readonly count=signal(0); readonly page=signal(1); readonly next=signal(false);
 downloadCsv(){if(!this.canExport())return;this.csv.download('jedel-public-orders.csv',['Order ID','Supplier','Order date','Expected delivery','Status','Items'],this.rows().map(order=>[order.order_id,order.supplier_name,order.order_date,order.expected_delivery_date,order.status,order.items.map(item=>`${item.product_name} (${item.quantity})`).join('; ')]));}
 constructor(){void this.load();}
 async load(){this.loading.set(true);this.error.set('');try{const result=await this.service.orders(this.page());this.rows.set(result.results);this.count.set(result.count);this.next.set(!!result.next);}catch(e){this.error.set(apiError(e));}finally{this.loading.set(false);}}
 change(delta:number){this.page.update(page=>page+delta);void this.load();}
}
