import { Component, DestroyRef, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, EMPTY, catchError, finalize, of, startWith, switchMap, tap, timer } from 'rxjs';
import { PublicCatalogService, PublicProduct, PublicProductOrdering } from '../core/data/public-catalog.service';
import { apiError } from '../core/data/api-errors';
import { displayProductName } from '../core/data/product-metadata';
import { UiLanguage } from '../core/ui-language';
import { ProductPhoto } from '../components/product-photo';
import { CsvExport } from '../core/data/csv-export';
import { Auth } from '../auth';
import { demoProductDescription, legacyProductDescription } from '../core/data/product-metadata';
@Component({selector: 'app-public-catalog', imports: [FormsModule, ProductPhoto, DecimalPipe], styles: [`.public-product-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:20px}.public-product-card{display:flex;flex-direction:column;gap:10px}.public-product-card h2{margin:0}.public-product-card .product-price{font-size:1.2rem;font-weight:750;color:var(--accent)}.public-product-card dl{margin:0}.public-product-card dt{color:var(--muted);font-size:.88rem}.public-product-card dd{margin:3px 0}.public-product-card .description{margin:0;color:var(--muted);line-height:1.55}`], template: `
  <div class="heading"><div><h1>{{ text('Products') }}</h1><p class="subtitle">{{ text('Explore the Jedel.Group product catalog.') }}</p></div>
  </div>
  <p class="hint">{{ text('Browse product names, descriptions and unit prices. Stock details and supplier contacts remain private.') }}</p>
  <div class="catalog-toolbar">
    <div class="search-field">
      <label for="catalog-search">{{ text('Search products') }}</label>
      <div class="search-control">
        <input id="catalog-search" #catalogSearch type="search" [placeholder]="text('Name or category')"
          [ngModel]="search()" (ngModelChange)="setSearch($event)" maxlength="100">
        @if (search()) {
          <button type="button" class="secondary clear-search" [title]="text('Clear search')"
            [attr.aria-label]="text('Clear search')" (click)="setSearch(''); catalogSearch.focus()">×</button>
        }
      </div>
    </div>
    <label>{{ text('Category') }}<select [ngModel]="category()" (ngModelChange)="setCategory($event)"><option value="">{{ text('All categories') }}</option>@for(value of categories(); track value) {<option [value]="value">{{value}}</option>}</select></label>
    <label>{{ text('Sort by') }}
      <select [ngModel]="ordering()" (ngModelChange)="setOrdering($event)">
        <option value="product_id">{{ text('Product ID ascending') }}</option>
        <option value="-product_id">{{ text('Product ID descending') }}</option>
        <option value="product_name">{{ text('Product name ascending') }}</option>
        <option value="-product_name">{{ text('Product name descending') }}</option>
        <option value="unit_price">{{ text('Unit price ascending') }}</option>
        <option value="-unit_price">{{ text('Unit price descending') }}</option>
      </select>
    </label>
    @if(canExport()) {<button type="button" class="secondary" [disabled]="loading() || !products().length" (click)="downloadCsv()">{{ text('Export current page CSV') }}</button>}
  </div>
  @if(categoryError()) {<p class="error" role="alert">{{ text('Categories could not be loaded.') }} <button class="secondary" (click)="loadCategories()">{{ text('Retry categories') }}</button></p>}
  @if(loading()) {<p role="status">{{ text('Loading products...') }}</p>}
  @else if(error()) {<p class="error" role="alert">{{ text(error()) }} <button class="secondary" (click)="refresh()">{{ text('Retry catalog') }}</button></p>}
  @else {
    <p role="status">{{ text('{count} product(s) found.', {count: count()}) }}</p>
    <div class="public-product-grid" [attr.aria-label]="text('Public product catalog')">
      @for(product of products(); track product.product_id) {
        <article class="panel catalog-card public-product-card">
            <app-product-photo [name]="product.product_name" [photoUrl]="product.photo_url" />
          <p class="eyebrow">{{ product.category || text('Uncategorized') }}</p>
          <h2>{{ displayName(product.product_name) }}</h2>
          <p class="product-price">{{ product.unit_price | number:'1.2-2' }} {{ text('KZT') }}</p>
          <div><h3>{{ text('Description') }}</h3><p class="description">{{ description(product) || text('No description is available for this product.') }}</p></div>
          <dl><div><dt>{{ text('Product ID') }}</dt><dd>#{{ product.product_id }}</dd></div></dl>
        </article>
      } @empty {<p class="panel empty-state">{{ text('No products match your search.') }}</p>}
    </div>
    <div class="actions catalog-pagination" [attr.aria-label]="text('Catalog pages')">
      <button class="secondary" [disabled]="!previous()" (click)="changePage(-1)">{{ text('Previous') }}</button>
      <span>{{ text('Page {page}', {page: page()}) }}</span>
      <button class="secondary" [disabled]="!next()" (click)="changePage(1)">{{ text('Next') }}</button>
    </div>
    @if (products().length) {
      <p class="hint"><a href="catalog-photos/credits.html">{{ text('Photo credits') }}</a></p>
    }
  }
`})
export class PublicCatalogPage {
  readonly displayName = displayProductName;
  readonly text = inject(UiLanguage).text;
  private readonly auth = inject(Auth);
  readonly canExport = () => !!(this.auth.user()?.capabilities.transition_orders || this.auth.user()?.capabilities.delete_records);
  private readonly csv = inject(CsvExport);
  private readonly service = inject(PublicCatalogService);
  private readonly destroy = inject(DestroyRef);
  private readonly requests = new Subject<number>();
  readonly search = signal(''); readonly category = signal(''); readonly page = signal(1);
  readonly ordering = signal<PublicProductOrdering>('product_id');
  readonly products = signal<PublicProduct[]>([]); readonly categories = signal<string[]>([]);
  readonly loading = signal(false); readonly error = signal(''); readonly categoryError = signal(false);
  readonly count = signal(0); readonly next = signal(false); readonly previous = signal(false);
  description(product: PublicProduct) { return demoProductDescription(product.product_name) || legacyProductDescription(product.product_id, product.product_name, product.category ?? ''); }
  downloadCsv() { if (!this.canExport()) return; this.csv.download('jedel-public-catalog.csv', ['Product ID', 'Product', 'Category', 'Unit price KZT'], this.products().map(p => [p.product_id, this.displayName(p.product_name), p.category, p.unit_price])); }
  constructor() {
    this.requests.pipe(startWith(0), switchMap(delay => {
      this.loading.set(true); this.error.set(''); this.products.set([]);
      // A new filter cancels both a pending debounce and the previous HTTP request.
      return (delay ? timer(delay) : of(0)).pipe(
        switchMap(() => this.service.products(this.search(), this.category(), this.page(), this.ordering())),
        tap(result => {this.products.set(result.results); this.count.set(result.count); this.next.set(!!result.next); this.previous.set(!!result.previous);}),
        catchError(error => {this.error.set(apiError(error)); return EMPTY;}),
        finalize(() => this.loading.set(false)));
    }), takeUntilDestroyed(this.destroy)).subscribe();
    this.loadCategories();
  }
  setSearch(value: string) {
    this.search.set(value);
    this.page.set(1);
    this.requests.next(value.trim() ? 250 : 0);
  }
  setCategory(value: string) {this.category.set(value); this.page.set(1); this.refresh();}
  setOrdering(value: PublicProductOrdering) {
    this.ordering.set(value);
    this.page.set(1);
    this.refresh();
  }
  changePage(delta: number) {if (this.loading() || (delta < 0 && !this.previous()) || (delta > 0 && !this.next())) return; this.page.update(page => page + delta); this.refresh();}
  refresh() {this.requests.next(0);}
  loadCategories() {
    this.categoryError.set(false);
    this.service.categories().pipe(takeUntilDestroyed(this.destroy)).subscribe({next: result => this.categories.set(result.results), error: () => this.categoryError.set(true)});
  }
}
