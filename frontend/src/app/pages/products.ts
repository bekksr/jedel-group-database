import { WorkspaceStatus } from './workspace-status';
import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { DecimalPipe } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { Product, Supplier } from "../models";
import { Store } from "../store";
import { catalogNamePrefix, demoProductDescription, displayCatalogName, isDemoProduct, legacyProductDescription } from '../core/data/product-metadata';
import { UiLanguage } from '../core/ui-language';
import { ProductPhoto } from '../components/product-photo';
import { CsvExport } from '../core/data/csv-export';

type ProductOrdering = '' | 'product_name' | '-product_name' | 'unit_price' | '-unit_price';
type StockFilter = '' | 'in' | 'out';

@Component({selector:"ng-component-products",
  imports: [WorkspaceStatus, DecimalPipe, FormsModule, RouterLink, ProductPhoto],
  template: `
    <h1>{{ text('Products') }}</h1>
    <p class="subtitle">{{ text('Browse the catalog, check warehouse stock, and add items to a purchase order.') }}</p>
    <app-workspace-status />
    @if (data.permissions().manageCatalog) {
      <button class="catalog-create" [disabled]="busy() || data.loading()" (click)="edit()">{{ text('New product') }}</button>
      @if (formOpen()) {
        <form class="panel narrow catalog-form" (ngSubmit)="save()">
          <h2>{{ text(editingId === undefined ? 'New product' : 'Edit product') }}</h2>
          <label>{{ text('Product name') }}<input name="product_name" [(ngModel)]="draft.product_name" required maxlength="100"></label>
          <label>{{ text('Category') }}<input name="category" [(ngModel)]="draft.category" maxlength="50"></label>
          <label>{{ text('Unit price') }}<input name="unit_price" type="number" [(ngModel)]="draft.unit_price" required min="0" max="99999999.99" step="0.01"></label>
          <p>{{ text('Stock changes only through confirmed deliveries.') }}</p>
          <div class="actions">
            <button [disabled]="busy() || data.loading()">{{ text('Save product') }}</button>
            <button type="button" class="secondary" [disabled]="busy()" (click)="formOpen.set(false)">{{ text('Cancel') }}</button>
          </div>
        </form>
      }
    }
    @if(error()) {<p class="error" role="alert">{{ text(error()) }}</p>}

    @if (data.loading()) {
      <p class="panel" role="status">{{ text('Loading products...') }}</p>
    } @else if (data.error()) {
      <p class="panel">{{ text('Restore the business connection using Retry workspace above.') }}</p>
    } @else {
      <div class="catalog-toolbar">
        <div class="search-field">
          <label for="products-search">{{ text('Search products') }}</label>
          <div class="search-control">
            <input id="products-search" #productSearch type="search" [ngModel]="query()"
              (ngModelChange)="query.set($event)" [placeholder]="text('Name, category, or description')" />
            @if (query()) {
              <button type="button" class="secondary clear-search" [title]="text('Clear search')"
                [attr.aria-label]="text('Clear search')" (click)="query.set(''); productSearch.focus()">×</button>
            }
          </div>
        </div>
        <label>{{ text('Category') }}
          <select [ngModel]="category()" (ngModelChange)="category.set($event)">
            <option value="">{{ text('All categories') }}</option>
            @for (name of categories(); track name) {
              <option [value]="name">{{ name }}</option>
            }
          </select>
        </label>
        <label>{{ text('Warehouse stock') }}
          <select [ngModel]="stock()" (ngModelChange)="stock.set($event)">
            <option value="">{{ text('Any availability') }}</option>
            <option value="in">{{ text('In stock') }}</option>
            <option value="out">{{ text('Out of stock') }}</option>
          </select>
        </label>
        <label>{{ text('Sort by') }}
          <select [ngModel]="ordering()" (ngModelChange)="ordering.set($event)">
            <option value="">{{ text('Default order') }}</option>
            <option value="product_name">{{ text('Product name ↑') }}</option>
            <option value="-product_name">{{ text('Product name ↓') }}</option>
            <option value="unit_price">{{ text('Unit price ↑') }}</option>
            <option value="-unit_price">{{ text('Unit price ↓') }}</option>
          </select>
        </label>
        <p class="result-count" role="status">{{ text('{count} of {total} products', {count: filtered().length, total: data.products().length}) }}</p>
        <button type="button" class="secondary" (click)="downloadCsv()">{{ text('Export CSV') }}</button>
      </div>

      @if (hasSampleProducts()) {
        <p class="hint">{{ text('Descriptions of sample products are illustrative.') }}</p>
      }
      <div class="cards catalog-cards">
        @for (product of filtered(); track product.product_id) {
          <article class="panel catalog-card" [attr.data-demo]="isDemo(product.product_name) ? 'true' : null">
            <app-product-photo [name]="product.product_name" />
            <p class="category">{{ product.category || text('Uncategorized') }}</p>
            <h2>{{ displayName(product.product_name) }}</h2>
            <div class="actions">@if(data.permissions().manageCatalog) {<button type="button" class="secondary" [disabled]="busy() || data.loading()" (click)="edit(product)">{{ text('Edit') }}</button>}@if(data.permissions().deleteRecords) {<button type="button" class="secondary" [disabled]="busy() || data.loading()" (click)="remove(product)">{{ text('Delete') }}</button>}</div>
            <dl class="product-facts">
              <div><dt>{{ text('Unit price') }}</dt><dd class="money">{{ product.unit_price | number: "1.2-2" }} ₸</dd></div>
              <div><dt>{{ text('Warehouse stock') }}</dt><dd>{{ product.stock_quantity }} {{ text('units') }}</dd></div>
            </dl>
            <details class="product-details" [open]="openProductId() === product.product_id">
              <summary (click)="toggleDetails($event, product.product_id)">{{ text('Product details') }}</summary>
              <div class="details-content">
                <p class="hint">{{ text('Product #{id}', {id: product.product_id}) }}</p>
                <h3>{{ text('Description') }}</h3>
                <p>{{ description(product) || text('No description is available for this product.') }}</p>
                <h3>{{ text('Suppliers from purchase orders') }}</h3>
                <ul class="supplier-history">
                  @for (supplier of purchasingSuppliers().get(product.product_id) ?? []; track supplier.supplier_id) {
                    <li>
                      @if (canOrder()) {
                        <a routerLink="/orders" [queryParams]="{ new: 1, product: product.product_id, supplier: supplier.supplier_id }">
                          {{ text('Order from {supplier}', {supplier: displayName(supplier.supplier_name)}) }}
                        </a>
                      } @else {
                        {{ displayName(supplier.supplier_name) }}
                      }
                    </li>
                  } @empty {
                    <li>{{ text('No supplier appears in this product’s purchase history.') }}</li>
                  }
                </ul>
              </div>
            </details>
            @if (canOrder()) {
              <a class="button secondary card-action" routerLink="/orders" [queryParams]="{ new: 1, product: product.product_id }">
                {{ text('Order this product') }}
              </a>
            }
          </article>
        } @empty {
          <div class="panel empty-state">
            @if (query().trim() || category() || stock()) {
              <p>{{ text('No products match your filters.') }}</p>
              <button type="button" class="secondary" (click)="query.set(''); category.set(''); stock.set('')">{{ text('Clear filters') }}</button>
            } @else {
              <p>{{ text('No products are available in this workspace.') }}</p>
            }
          </div>
        }
      </div>
      @if (filtered().length) {
        <p class="hint"><a href="catalog-photos/credits.html">{{ text('Photo credits') }}</a></p>
      }
    }
  `,
})
export class ProductsPage {
  private readonly language = inject(UiLanguage);
  readonly text = this.language.text;
  readonly displayName = displayCatalogName;
  readonly isDemo = isDemoProduct;
  readonly openProductId = signal<number | null>(null);
  description(product: Product) { return product.description || demoProductDescription(product.product_name) || legacyProductDescription(product.product_id, product.product_name, product.category); }
  toggleDetails(event: Event, id: number) { event.preventDefault(); this.openProductId.update(current => current === id ? null : id); }
  private readonly route = inject(ActivatedRoute);
  constructor() {
    let opened = false;
    effect(() => {
      if (!opened && this.route.snapshot.data?.['create'] && this.data.permissions().manageCatalog && !this.data.loading()) {
        opened = true; untracked(() => this.edit());
      }
    });
  }
  readonly busy = signal(false); readonly error = signal(''); readonly formOpen = signal(false);
  editingId?: number;
  private editingPrefix = '';
  draft = {product_name: '', category: '', unit_price: 0};
  edit(p?: Product) {
    if (this.busy() || !this.data.permissions().manageCatalog) return;
    this.editingId = p?.product_id;
    this.editingPrefix = catalogNamePrefix(p?.product_name ?? '');
    this.draft = p ? {product_name: this.displayName(p.product_name), category: p.category, unit_price: p.unit_price} : {product_name: '', category: '', unit_price: 0};
    this.error.set(''); this.formOpen.set(true);
  }
  async save() {
    if (this.busy() || this.data.loading()) return;
    this.busy.set(true); this.error.set('');
    try { await this.data.saveProduct({...this.draft, product_name: this.editingPrefix + this.draft.product_name}, this.editingId); this.formOpen.set(false); }
    catch(e) { this.error.set((e as Error).message); } finally { this.busy.set(false); }
  }
  async remove(p: Product) {
    if (this.busy() || !confirm(this.text('Delete product {name}?', {name: this.displayName(p.product_name)}))) return;
    this.busy.set(true); this.error.set('');
    try { await this.data.deleteProduct(p.product_id); } catch(e) { this.error.set((e as Error).message); } finally { this.busy.set(false); }
  }

  readonly data = inject(Store);
  private readonly csv = inject(CsvExport);
  downloadCsv() { this.csv.download('jedel-products.csv', ['Product ID', 'Product', 'Category', 'Unit price KZT', 'Stock units'], this.filtered().map(p => [p.product_id, this.displayName(p.product_name), p.category, p.unit_price, p.stock_quantity])); }
  readonly query = signal("");
  readonly category = signal("");
  readonly stock = signal<StockFilter>('');
  readonly ordering = signal<ProductOrdering>('');
  readonly canOrder = computed(() => this.data.canWrite() && this.data.permissions().createOrders);
  readonly categories = computed(() =>
    [...new Set(this.data.products().map((product) => product.category).filter(Boolean))].sort(),
  );
  readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    const category = this.category();
    const stock = this.stock();
    const products = this.data.products().filter((product) => {
      const inStock = product.stock_quantity > 0;
      return (!category || product.category === category) &&
        (!stock || inStock === (stock === 'in')) &&
        [product.product_name, product.category, this.description(product) ?? ""]
          .some((field) => field.toLowerCase().includes(query));
    });

    const ordering = this.ordering();
    switch (ordering) {
      case 'product_name':
      case '-product_name': {
        const collator = new Intl.Collator(this.language.current());
        const direction = ordering === 'product_name' ? 1 : -1;
        return products.sort((a, b) =>
          direction * collator.compare(this.displayName(a.product_name), this.displayName(b.product_name)),
        );
      }
      case 'unit_price':
        return products.sort((a, b) => a.unit_price - b.unit_price);
      case '-unit_price':
        return products.sort((a, b) => b.unit_price - a.unit_price);
      default:
        return products;
    }
  });
  readonly hasSampleProducts = computed(() => this.filtered().some(product => isDemoProduct(product.product_name)));
  readonly purchasingSuppliers = computed(() => {
    const orderSuppliers = new Map(this.data.orders()
      .filter((order) => order.status !== "Cancelled")
      .map((order) => [order.order_id, order.supplier_id] as const));
    const suppliersById = new Map(this.data.suppliers().map((supplier) => [supplier.supplier_id, supplier] as const));
    const byProduct = new Map<number, Set<Supplier>>();
    for (const item of this.data.items()) {
      const supplier = suppliersById.get(orderSuppliers.get(item.order_id) ?? 0);
      if (!supplier) continue;
      const matches = byProduct.get(item.product_id) ?? new Set<Supplier>();
      matches.add(supplier);
      byProduct.set(item.product_id, matches);
    }
    return byProduct;
  });
}
