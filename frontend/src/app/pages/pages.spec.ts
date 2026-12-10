import { BehaviorSubject } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { Auth } from '../auth';
import { vi } from 'vitest';
import { provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { Store } from "../store";
import { TestBed } from "@angular/core/testing";
import {
  provideRouter,
  ActivatedRoute,
  convertToParamMap,
} from "@angular/router";
import { describe, expect, it, beforeEach } from "vitest";
import { RegisterPage } from "./register";
import { OrdersPage } from "./orders";
import { ProductsPage } from "./products";
import { SuppliersPage } from "./suppliers";
import { HomePage } from "./home";
import { PurchaseOrder } from '../models';
describe("Pages", () => {
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  beforeEach(async () => {
    queryParams = new BehaviorSubject(convertToParamMap({mode:"register",new:1,supplier:2,product:3}));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParams,
            snapshot: {
              data: {},
              queryParamMap: queryParams.value,
            },
          },
        },
      ],
    });
    await TestBed.inject(Store).useDemo();
  });
  it("renders every page", async () => {
    for (const page of [
      HomePage,
      ProductsPage,
      SuppliersPage,
      OrdersPage,
      RegisterPage,
    ]) {
      const f = TestBed.createComponent(page as typeof HomePage);
      await f.whenStable();
      expect(f.nativeElement.querySelector("h1")).toBeTruthy();
      f.destroy();
    }
  });
  it("prefills supplier/product and creates the selected order", async () => {
    const f = TestBed.createComponent(OrdersPage);
    await f.whenStable();
    await f.whenStable();
    const p = f.componentInstance;
    expect(p.form.controls.supplier_id.value).toBe(2);
    expect(p.items.at(0).controls.product_id.value).toBe(3);
    await p.save();
    await f.whenStable();
    expect(p.selected()?.supplier_id).toBe(2);
    expect(p.formOpen()).toBe(false);
    expect(f.nativeElement.textContent).toContain("Order #7");
  });
  it("retains a rejected draft and shows its error", async () => {
    const f = TestBed.createComponent(OrdersPage);
    await f.whenStable();
    const p = f.componentInstance;
    p.items.push(p.itemGroup());
    p.items.at(1).patchValue({ product_id: 3 });
    await p.save();
    await f.whenStable();
    expect(p.formOpen()).toBe(true);
    expect(p.items.length).toBe(2);
    expect(f.nativeElement.querySelector("[role=alert]").textContent).toContain(
      "only once",
    );
  });
  it("updates the order prefill when the route query changes", async () => {
    const f = TestBed.createComponent(OrdersPage);
    await f.whenStable();
    queryParams.next(convertToParamMap({ new: 1, supplier: 1, product: 2 }));
    await f.whenStable();
    expect(f.componentInstance.form.controls.supplier_id.value).toBe(1);
    expect(f.componentInstance.items.at(0).controls.product_id.value).toBe(2);
  });
  it("filters products by description and category and resolves suppliers from orders", () => {
    const p = TestBed.createComponent(ProductsPage).componentInstance;
    p.query.set(" PORTABLE ");
    expect(p.filtered().map((product) => product.product_id)).toEqual([1]);
    p.category.set("Furniture");
    expect(p.filtered()).toHaveLength(0);
    expect([...p.purchasingSuppliers().get(3)!].map((supplier) => supplier.supplier_id).sort()).toEqual([2, 3]);
  });
  it('combines product search, category and stock with sorting by price or display name', () => {
    const page = TestBed.createComponent(ProductsPage).componentInstance;
    vi.spyOn(page.data, 'products').mockReturnValue([
      {product_id: 1, product_name: '[DEMO] Zebra Monitor', category: 'Electronics', unit_price: 90, stock_quantity: 1},
      {product_id: 2, product_name: 'Alpha Monitor', category: 'Electronics', unit_price: 100, stock_quantity: 3},
      {product_id: 3, product_name: 'Studio Monitor', category: 'Electronics', unit_price: 50, stock_quantity: 0},
      {product_id: 4, product_name: 'Monitor shelf', category: 'Furniture', unit_price: 20, stock_quantity: 5},
      {product_id: 5, product_name: 'Keyboard', category: 'Electronics', unit_price: 30, stock_quantity: 2},
    ]);

    page.query.set(' monitor ');
    page.category.set('Electronics');
    page.stock.set('in');
    page.ordering.set('-unit_price');
    expect(page.filtered().map(product => product.product_id)).toEqual([2, 1]);
    page.ordering.set('unit_price');
    expect(page.filtered().map(product => product.product_id)).toEqual([1, 2]);
    page.ordering.set('product_name');
    expect(page.filtered().map(product => product.product_id)).toEqual([2, 1]);
    page.stock.set('out');
    expect(page.filtered().map(product => product.product_id)).toEqual([3]);
  });
  it('opens only the selected product and toggles it closed', async () => {
    const fixture = TestBed.createComponent(ProductsPage); fixture.detectChanges(); await fixture.whenStable();
    const summaries = fixture.nativeElement.querySelectorAll('details summary') as NodeListOf<HTMLElement>;
    expect(summaries.length).toBeGreaterThan(1);
    summaries[0]!.click(); fixture.detectChanges();
    let details = fixture.nativeElement.querySelectorAll('details') as NodeListOf<HTMLDetailsElement>;
    expect(details[0]!.open).toBe(true); expect(details[1]!.open).toBe(false);
    summaries[1]!.click(); fixture.detectChanges();
    details = fixture.nativeElement.querySelectorAll('details');
    expect(details[0]!.open).toBe(false); expect(details[1]!.open).toBe(true);
    summaries[1]!.click(); fixture.detectChanges(); expect(details[1]!.open).toBe(false);
  });
  it('edits a clean product name while preserving its stored demo marker', async () => {
    const page = TestBed.createComponent(ProductsPage).componentInstance;
    const save = vi.spyOn(page.data, 'saveProduct').mockResolvedValue(undefined);
    page.edit({product_id: 91, product_name: '[DEMO] Notebook Air 13', category: 'Laptops', unit_price: 100, stock_quantity: 3});
    expect(page.draft.product_name).toBe('Notebook Air 13');
    await page.save();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({product_name: '[DEMO] Notebook Air 13'}), 91);
  });
  it('opens product edit details in view, offers category choices and saves a custom category', async () => {
    const fixture = TestBed.createComponent(ProductsPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const save = vi.spyOn(page.data, 'saveProduct').mockResolvedValue(undefined);
    const product = page.data.products()[0]!;
    page.edit(product);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve, 10));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.catalog-form')).toBeTruthy();
    expect(document.activeElement?.getAttribute('name')).toBe('product_name');
    expect(fixture.nativeElement.querySelector('select[name="category"] option[value="__custom__"]')).toBeTruthy();
    page.setCategoryChoice('__custom__');
    page.setCustomCategory('Demo category');
    page.draft.product_name = 'Updated sample';
    await page.save();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({category: 'Demo category', product_name: expect.any(String)}), product.product_id);
  });
  it('offers an image upload to catalog managers and uploads after product save', async () => {
    const fixture = TestBed.createComponent(ProductsPage);
    const page = fixture.componentInstance;
    Object.defineProperty(page.data, 'mode', {configurable: true, value: 'api'});
    Object.defineProperty(page.data, 'permissions', {configurable: true, value: signal({manageCatalog: true, createOrders: true, transitionOrders: false, deleteRecords: false})});
    const save = vi.spyOn(page.data, 'saveProduct').mockResolvedValue(321);
    const upload = vi.spyOn(page.data, 'uploadProductPhoto').mockResolvedValue();
    fixture.detectChanges();
    page.edit(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[type="file"][name="photo"]')).toBeTruthy();
    page.draft.product_name = 'Keyboard';
    page.selectedPhoto.set(new File(['image bytes'], 'keyboard.png', {type: 'image/png'}));
    await page.save();
    expect(save).toHaveBeenCalledOnce();
    expect(upload).toHaveBeenCalledWith(321, expect.objectContaining({name: 'keyboard.png'}));
    expect(page.formOpen()).toBe(false);
  });
  it("finds suppliers by contact details", () => {
    const p = TestBed.createComponent(SuppliersPage).componentInstance;
    p.query.set(" GLOBAL@EXAMPLE.COM ");
    expect(p.filtered().map((supplier) => supplier.supplier_id)).toEqual([2]);
  });
  it('displays a clean supplier name and preserves its stored marker when editing', async () => {
    const fixture = TestBed.createComponent(SuppliersPage);
    const page = fixture.componentInstance;
    const supplier = {supplier_id: 1, supplier_name: '[DEMO] Sample supplier', email: 's@example.test', phone: '', address: ''};
    vi.spyOn(page.data, 'suppliers').mockReturnValue([supplier]);
    const save = vi.spyOn(page.data, 'saveSupplier').mockResolvedValue(undefined);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.catalog-card h2').textContent).toBe('Sample supplier');

    page.edit(supplier);
    expect(page.draft.supplier_name).toBe('Sample supplier');
    page.draft.supplier_name = 'Updated supplier';
    await page.save();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({supplier_name: '[DEMO] Updated supplier'}), 1);
  });
  it('previews captured prices for existing Pending items and current prices for new orders', async () => {
    const fixture = TestBed.createComponent(OrdersPage); await fixture.whenStable();
    const page = fixture.componentInstance;
    vi.spyOn(page.data, 'products').mockReturnValue([{product_id:1,product_name:'Price snapshot fixture',category:'Test',unit_price:99,stock_quantity:0}]);
    vi.spyOn(page.data, 'items').mockReturnValue([{item_id:1,order_id:42,product_id:1,quantity:2,unit_price:10}]);
    page.items.at(0).patchValue({product_id:1,quantity:2});
    page.editingId.set(42); expect(page.draftTotal()).toBe(20);
    page.editingId.set(null); expect(page.draftTotal()).toBe(198);
  });
  it('calculates demo cashback only for delivered orders independently of the status filter', async () => {
    const fixture = TestBed.createComponent(OrdersPage);
    const page = fixture.componentInstance;
    const base = {supplier_id: 1, order_date: '2026-11-20', expected_delivery_date: null};
    const orders = signal<PurchaseOrder[]>([
      {...base, order_id: 1, status: 'Delivered', total: 199.99},
      {...base, order_id: 2, status: 'Approved', total: 305},
      {...base, order_id: 3, status: 'Cancelled', total: 500},
      {...base, order_id: 4, status: 'Pending', total: 700},
    ]);
    vi.spyOn(page.data, 'mode', 'get').mockReturnValue('api');
    vi.spyOn(page.data, 'orders').mockImplementation(orders);
    expect(page.demoBonusBalance()).toBe(1);
    page.status.set('Cancelled');
    page.selectedId.set(3);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.cashback-reward')).toBeNull();
    expect(page.demoBonusBalance()).toBe(1);

    orders.update(items => items.map(order => order.order_id === 2 ? {...order, status: 'Delivered'} : order));
    page.selectedId.set(2);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.cashback-reward')?.textContent).toContain('Virtual cashback points');
    expect(fixture.nativeElement.querySelector('.cashback-reward')?.textContent).toContain('+3');
    expect(page.demoBonusBalance()).toBe(4);
  });
  it("rejects invalid registration and mismatched passwords then clears passwords", async () => {
    vi.spyOn(TestBed.inject(Auth), "register").mockResolvedValue(undefined);
    const p = TestBed.createComponent(RegisterPage).componentInstance;
    await p.submit();
    expect(p.success()).toBe(false);
    p.form.setValue({
      name: "Test User",
      username: "test-user",
      email: "test@example.com",
      password: "test12345",
      confirm: "different",
    });
    await p.submit();
    expect(p.fieldError("confirm")).toContain("match");
    p.form.controls.confirm.setValue("test12345");
    await p.submit();
    expect(p.success()).toBe(true);
    expect(p.form.controls.password.value).toBe("");
    expect(p.form.controls.confirm.value).toBe("");
  });
  it('never reports successful registration when account schema setup is missing', async () => {
    vi.spyOn(TestBed.inject(Auth), 'register').mockRejectedValue(new HttpErrorResponse({status: 503, error: {code: 'authentication_setup_required'}}));
    const page = TestBed.createComponent(RegisterPage).componentInstance;
    page.form.setValue({name: 'Applicant', username: 'applicant', email: 'applicant@example.test', password: 'Valid-password-982!x', confirm: 'Valid-password-982!x'});
    await page.submit();
    expect(page.success()).toBe(false);
    expect(page.error()).toContain('database setup');
    expect(page.form.controls.password.value).toBe('Valid-password-982!x');
  });

});
