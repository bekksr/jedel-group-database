import { WorkspaceStatus } from './workspace-status';
import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, signal, untracked, ViewChild } from "@angular/core";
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
  styles: [`
    .catalog-form{width:min(100%,900px);margin:0 auto var(--section-gap);padding:clamp(20px,3vw,34px);border:1px solid var(--line);background:linear-gradient(145deg,var(--surface),var(--surface-subtle));box-shadow:0 18px 48px #14233d18;scroll-margin-top:32px;animation:form-enter 180ms ease-out}
    @keyframes form-enter{from{opacity:0;transform:translateY(8px)}}
    .dialog-backdrop{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:16px;background:#07142688;backdrop-filter:blur(3px)}.confirm-dialog{box-sizing:border-box;width:min(440px,100%);padding:24px;border:1px solid var(--line);border-radius:16px;background:var(--surface);color:var(--text);box-shadow:0 24px 80px #07142655}.confirm-dialog h2{margin-top:0}.confirm-dialog .actions{justify-content:flex-end}.confirm-dialog .danger{border-color:#b42318;background:#b42318;color:#fff}
    .form-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:24px;padding-bottom:18px;border-bottom:1px solid var(--line)}.form-heading h2{margin:0}.form-heading p{margin:6px 0 0;color:var(--muted)}.form-title{display:flex;align-items:flex-start;gap:12px}.form-icon{display:grid;width:42px;height:42px;flex:0 0 42px;place-items:center;border-radius:12px;background:var(--tint);color:var(--accent);font-size:20px}.form-close{min-width:42px;padding-inline:12px;font-size:20px;line-height:1}
    .product-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 22px}.form-field{display:grid;align-content:start;gap:7px;font-weight:650}.form-field>label{display:block}.product-form-grid input,.product-form-grid select{width:100%;min-height:46px;box-sizing:border-box}.field-hint{margin:0;color:var(--muted);font-size:12px;font-weight:400}.category-new{grid-column:1/-1}
    .photo-drop{position:relative;display:grid;place-items:center;min-height:150px;padding:18px;border:1px dashed var(--input-line);border-radius:14px;background:var(--tint);text-align:center;cursor:pointer;transition:border-color 150ms ease,background-color 150ms ease}.photo-drop:hover,.photo-drop:focus-within{border-color:var(--accent);background:var(--surface-subtle)}.photo-drop strong{display:block;margin-bottom:5px}.photo-drop small{color:var(--muted)}.photo-drop input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.photo-preview{display:block;max-width:min(100%,420px);max-height:230px;object-fit:contain;border-radius:10px;margin:0 auto 10px}.current-photo{display:block;width:min(100%,300px);margin:0 auto 12px}.photo-field{grid-column:1/-1}.photo-controls{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}.form-note{margin:18px 0;color:var(--muted)}.form-footer{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:22px;padding-top:18px;border-top:1px solid var(--line)}.form-footer p{margin:0;color:var(--muted);font-size:13px}
    @media(max-width:640px){.product-form-grid{grid-template-columns:1fr}.photo-field{grid-column:auto}.form-heading{align-items:center}}
  `],
  template: `
    <h1>{{ text('Products') }}</h1>
    <p class="subtitle">{{ text('Browse the catalog, check warehouse stock, and add items to a purchase order.') }}</p>
    <app-workspace-status />
    @if (data.permissions().manageCatalog) {
      <button class="catalog-create" [disabled]="busy() || data.loading()" (click)="edit()">{{ text('New product') }}</button>
      @if (formOpen()) {
        <form #catalogForm class="panel catalog-form" aria-labelledby="product-form-title" (ngSubmit)="save()">
          <div class="form-heading"><div class="form-title"><span class="form-icon" aria-hidden="true">{{ editingId === undefined ? '+' : '✎' }}</span><div><h2 id="product-form-title">{{ text(editingId === undefined ? 'New product' : 'Edit product') }}</h2><p>{{ text('Add product details and an optional photo.') }}</p></div></div><button type="button" class="secondary form-close" [attr.aria-label]="text('Close form')" [title]="text('Close form')" [disabled]="busy()" (click)="closeForm()">×</button></div>
          <div class="product-form-grid">
          <div class="form-field"><label for="product-name">{{ text('Product name') }}</label><input id="product-name" name="product_name" aria-describedby="product-name-hint" [(ngModel)]="draft.product_name" required maxlength="100" autocomplete="off" [placeholder]="text('For example, Wireless Keyboard')"><small id="product-name-hint" class="field-hint">{{ text('Use a clear product name customers can search for.') }}</small></div>
          <div class="form-field"><label for="product-category">{{ text('Category') }}</label>
            <select id="product-category" name="category" aria-describedby="product-category-hint" [attr.aria-label]="text('Category')" [ngModel]="categoryChoice()" (ngModelChange)="setCategoryChoice($event)">
              <option value="">{{ text('Choose a category') }}</option>
              @for (name of categories(); track name) { <option [value]="name">{{ name }}</option> }
              <option value="__custom__">{{ text('Add a new category...') }}</option>
            </select>
            <small id="product-category-hint" class="field-hint">{{ text('Select a category already used in your catalog, or add a new one.') }}</small>
          </div>
          @if (categoryChoice() === '__custom__') {
            <div class="form-field category-new"><label for="custom-product-category">{{ text('New category') }}</label><input id="custom-product-category" name="custom_category" [(ngModel)]="customCategory" maxlength="50" required [placeholder]="text('For example, Office equipment')"></div>
          }
          <div class="form-field"><label for="unit-price">{{ text('Unit price') }}</label><input id="unit-price" name="unit_price" type="number" aria-describedby="unit-price-hint" [(ngModel)]="draft.unit_price" required min="0" max="99999999.99" step="0.01"><small id="unit-price-hint" class="field-hint">{{ text('Price in KZT. Stock is updated through confirmed deliveries.') }}</small></div>
          @if (data.mode === 'api') {
            <div class="photo-field">
              @if (selectedPhoto(); as photo) { <img class="photo-preview" [src]="photoPreview()" [alt]="text('Selected product photo')"><div class="photo-controls"><p class="hint">{{ text('Selected: {name}', {name: photo.name}) }}</p><button type="button" class="secondary" [disabled]="busy()" (click)="clearPhoto()">{{ text('Remove selected photo') }}</button></div> }
              @else if (editingProduct(); as product) { <app-product-photo class="current-photo" [name]="product.product_name" [photoUrl]="product.photo_url" /> }
              <label class="photo-drop" (dragover)="$event.preventDefault()" (drop)="dropPhoto($event)">
                <span><strong>{{ text(selectedPhoto() ? 'Choose another photo' : (editingId !== undefined && editingProduct()?.photo_url ? 'Replace product photo' : 'Add a product photo')) }}</strong><small>{{ text('JPEG, PNG or WebP · up to 5 MB') }}</small></span>
                <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" (change)="selectPhoto($event)" [disabled]="busy()">
              </label>
            </div>
          }
          </div>
          <div class="form-footer"><p>{{ text('Your changes appear in the shared product catalog after saving.') }}</p><div class="actions">
            <button [disabled]="busy() || data.loading()">{{ text(savedProductId() ? 'Retry photo upload' : 'Save product') }}</button>
            <button type="button" class="secondary" [disabled]="busy()" (click)="closeForm()">{{ text('Cancel') }}</button>
          </div></div>
        </form>
      }
    }
    @if(error()) {<p class="error" role="alert">{{ text(error()) }}</p>}
    @if (deleteTarget(); as item) {
      <div class="dialog-backdrop"><section class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-product-title">
        <h2 id="delete-product-title">{{ text('Delete product?') }}</h2>
        <p>{{ text('Delete product {name}?', {name: displayName(item.product_name)}) }}</p>
        <p class="hint">{{ text('Products with stock or order history cannot be deleted.') }}</p>
        <div class="actions"><button type="button" class="secondary" [disabled]="busy()" (click)="deleteTarget.set(null)">{{ text('Cancel') }}</button><button type="button" class="danger" [disabled]="busy()" (click)="confirmRemove(item)">{{ text('Delete') }}</button></div>
      </section></div>
    }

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
        @if (data.permissions().transitionOrders || data.permissions().deleteRecords) {<button type="button" class="secondary" (click)="downloadCsv()">{{ text('Export CSV') }}</button>}
      </div>

      @if (hasSampleProducts()) {
        <p class="hint">{{ text('Descriptions of sample products are illustrative.') }}</p>
      }
      <div class="cards catalog-cards">
        @for (product of filtered(); track product.product_id) {
          <article class="panel catalog-card" [attr.data-demo]="isDemo(product.product_name) ? 'true' : null">
            <app-product-photo [name]="product.product_name" [photoUrl]="product.photo_url" />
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
  private readonly injector = inject(Injector);
  @ViewChild('catalogForm') private catalogForm?: ElementRef<HTMLFormElement>;
  constructor() {
    let opened = false;
    effect(() => {
      if (!opened && this.route.snapshot.data?.['create'] && this.data.permissions().manageCatalog && !this.data.loading()) {
        opened = true; untracked(() => this.edit());
      }
    });
  }
  readonly busy = signal(false); readonly error = signal(''); readonly formOpen = signal(false);
  readonly selectedPhoto = signal<File | null>(null);
  readonly savedProductId = signal<number | null>(null);
  readonly deleteTarget = signal<Product | null>(null);
  readonly photoPreview = signal('');
  readonly categoryChoice = signal('');
  customCategory = '';
  readonly editingProduct = computed(() => this.data.products().find(product => product.product_id === this.editingId));
  editingId?: number;
  private editingPrefix = '';
  draft = {product_name: '', category: '', unit_price: 0};
  edit(p?: Product) {
    if (this.busy() || !this.data.permissions().manageCatalog) return;
    this.editingId = p?.product_id;
    this.setSelectedPhoto(null); this.savedProductId.set(null);
    this.categoryChoice.set(p?.category ?? ''); this.customCategory = '';
    this.editingPrefix = catalogNamePrefix(p?.product_name ?? '');
    this.draft = p ? {product_name: this.displayName(p.product_name), category: p.category, unit_price: p.unit_price} : {product_name: '', category: '', unit_price: 0};
    this.error.set(''); this.formOpen.set(true);
    afterNextRender(() => {
      const form = this.catalogForm?.nativeElement;
      form?.scrollIntoView?.({behavior: 'smooth', block: 'start'});
      form?.querySelector<HTMLInputElement>('[name="product_name"]')?.focus({preventScroll: true});
    }, {injector: this.injector});
  }
  closeForm() { if (this.busy()) return; this.formOpen.set(false); this.setSelectedPhoto(null); this.savedProductId.set(null); }
  clearPhoto() { if (this.busy()) return; this.setSelectedPhoto(null); this.savedProductId.set(null); }
  setCategoryChoice(value: string) {
    this.categoryChoice.set(value);
    if (value !== '__custom__') this.draft = {...this.draft, category: value};
    else this.draft = {...this.draft, category: this.customCategory};
  }
  async save() {
    if (this.busy() || this.data.loading()) return;
    this.busy.set(true); this.error.set('');
    try {
      const productId = await this.data.saveProduct({...this.draft, category: this.categoryChoice() === '__custom__' ? this.customCategory : this.categoryChoice(), product_name: this.editingPrefix + this.draft.product_name}, this.savedProductId() ?? this.editingId) as number | undefined;
      if (productId !== undefined) this.editingId = productId;
      const photo = this.selectedPhoto();
      if (photo && productId !== undefined && this.data.mode === 'api') {
        this.savedProductId.set(productId);
        if (!this.data.uploadProductPhoto) throw new Error('Photo upload is not available. Refresh the page and try again.');
        await this.data.uploadProductPhoto(productId, photo);
      }
      this.formOpen.set(false); this.setSelectedPhoto(null); this.savedProductId.set(null);
    }
    catch(e) { this.error.set((e as Error).message); } finally { this.busy.set(false); }
  }
  selectPhoto(event: Event) {
    const input = event.target as HTMLInputElement;
    this.choosePhoto(input.files?.[0] ?? null, input);
  }
  dropPhoto(event: DragEvent) {
    event.preventDefault();
    this.choosePhoto(event.dataTransfer?.files?.[0] ?? null);
  }
  private choosePhoto(file: File | null, input?: HTMLInputElement) {
    this.error.set(''); this.savedProductId.set(null);
    if (file && file.size > 5 * 1024 * 1024) { this.error.set('Image must be 5 MB or smaller.'); if (input) input.value = ''; return; }
    if (file && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { this.error.set('Choose a JPEG, PNG, or WebP image.'); if (input) input.value = ''; return; }
    this.setSelectedPhoto(file);
  }
  private setSelectedPhoto(file: File | null) {
    const previous = this.photoPreview();
    if (previous) URL.revokeObjectURL(previous);
    this.selectedPhoto.set(file);
    this.photoPreview.set(file ? URL.createObjectURL(file) : '');
  }
  setCustomCategory(value: string) {
    this.customCategory = value;
    this.draft = {...this.draft, category: value};
  }
  async remove(p: Product) {
    if (this.busy()) return;
    this.deleteTarget.set(p);
  }
  async confirmRemove(p: Product) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    try { await this.data.deleteProduct(p.product_id); this.deleteTarget.set(null); } catch(e) { this.error.set((e as Error).message); } finally { this.busy.set(false); }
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
