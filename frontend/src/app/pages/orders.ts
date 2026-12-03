import { WorkspaceStatus } from './workspace-status';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { DecimalPipe } from "@angular/common";
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { ActivatedRoute, ParamMap } from "@angular/router";
import { Store } from "../store";
import { ProductSelector } from '../components/product-selector';
import { displayCatalogName } from '../core/data/product-metadata';
import { UiLanguage } from '../core/ui-language';
import { CsvExport } from '../core/data/csv-export';
import {
  allowedTransitions,
  localDate,
  ORDER_STATUSES,
  OrderStatus,
  orderTotal,
  PurchaseOrder,
} from "../models";
@Component({selector:"ng-component-orders",
  imports: [WorkspaceStatus, DecimalPipe, FormsModule, ReactiveFormsModule, ProductSelector],
  templateUrl: "./orders.html",
})
export class OrdersPage {
  readonly text = inject(UiLanguage).text;
  readonly displayName = displayCatalogName;
  readonly data = inject(Store);
  private readonly csv = inject(CsvExport);
  downloadCsv() { this.csv.download('jedel-orders.csv', ['Order ID', 'Supplier', 'Date', 'Status', 'Total KZT'], this.filtered().map(o => [o.order_id, this.supplierName(o.supplier_id), o.order_date, o.status, this.total(o)])); }
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly orderDetails = viewChild<ElementRef<HTMLElement>>("orderDetails");
  readonly statuses = ORDER_STATUSES;
  readonly orderStages: Readonly<Partial<Record<OrderStatus, number>>> = {
    Pending: 1,
    Approved: 2,
    Delivered: 3,
  };
  readonly demoCashbackRate = 1;
  readonly demoBonusBalance = computed(() =>
    this.data.orders().reduce((balance, order) => balance + this.demoBonus(order), 0),
  );
  readonly transitions = allowedTransitions;
  readonly formOpen = signal(false);
  readonly saving = signal(false);
  readonly editingId = signal<number | null>(null);
  canCreate() {
    return (
      this.data.canWrite() &&
      this.data.permissions().createOrders &&
      !this.data.loading() &&
      !this.data.busy() &&
      !this.saving()
    );
  }
  canTransition() {
    return (
      this.data.canWrite() &&
      this.data.permissions().transitionOrders &&
      !this.data.loading() &&
      !this.data.busy() &&
      !this.saving()
    );
  }
  readonly selectedId = signal<number | null>(null);
  readonly error = signal("");
  readonly status = signal("");
  readonly selected = computed(() =>
    this.data.orders().find((o) => o.order_id === this.selectedId()),
  );
  readonly filtered = computed(() =>
    this.data
      .orders()
      .filter((o) => !this.status() || o.status === this.status())
      .slice()
      .sort((a, b) => b.order_id - a.order_id),
  );
  readonly form = this.fb.group({
    supplier_id: [0, Validators.min(1)],
    order_date: [localDate(), Validators.required],
    expected_delivery_date: [""],
    items: this.fb.array([this.itemGroup()]),
  });
  constructor() {
    const route = inject(ActivatedRoute);
    const queryParams = toSignal(route.queryParamMap, { initialValue: route.snapshot.queryParamMap });
    let applied: ParamMap | undefined;
    effect(() => {
      const params = queryParams();
      if (params === applied || (!params.get("new") && !route.snapshot.data?.["create"]) || !this.canCreate()) return;
      applied = params;
      untracked(() => this.open(Number(params.get("supplier")), Number(params.get("product"))));
    });
  }
  itemGroup() {
    return this.fb.group({
      product_id: [0, Validators.min(1)],
      quantity: [
        1,
        [
          Validators.required,
          Validators.min(1),
          Validators.max(2147483647),
          Validators.pattern(/^\d+$/),
        ],
      ],
    });
  }
  get items() {
    return this.form.controls.items;
  }
  supplierName(id: number) {
    return this.displayName(
      this.data.suppliers().find((s) => s.supplier_id === id)?.supplier_name ??
      this.text('Unknown supplier')
    );
  }
  productName(id: number) {
    return this.displayName(
      this.data.products().find((p) => p.product_id === id)?.product_name ??
      this.text('Unknown product')
    );
  }
  orderItems(id: number) {
    return this.data.items().filter((i) => i.order_id === id);
  }
  total(order: PurchaseOrder) {
    return this.data.mode === "api"
      ? (order.total ?? 0)
      : orderTotal(order.order_id, this.data.items());
  }
  demoBonus(order: PurchaseOrder): number {
    return order.status === "Delivered"
      ? Math.floor(this.total(order) * this.demoCashbackRate / 100)
      : 0;
  }
  draftTotal() {
    return (
      this.items
        .getRawValue()
        .reduce(
          (sum, i) =>
            sum +
            Math.round(
                (this.editingId() === null ? this.data.products().find((p) => p.product_id === i.product_id)?.unit_price ?? 0
                  : this.orderItems(this.editingId()!).find(item => item.product_id === i.product_id)?.unit_price
                    ?? this.data.products().find((p) => p.product_id === i.product_id)?.unit_price ?? 0) * 100,
            ) *
              (Number.isFinite(i.quantity) && i.quantity > 0 ? i.quantity : 0),
          0,
        ) / 100
    );
  }
  edit(id: number) {
    if (!this.canCreate() || this.data.mode !== 'api') return;
    const order = this.data.orders().find(o => o.order_id === id);
    if (!order || order.status !== 'Pending') return;
    this.open(); this.editingId.set(id);
    this.form.patchValue({supplier_id: order.supplier_id, order_date: order.order_date, expected_delivery_date: order.expected_delivery_date ?? ''});
    this.items.clear();
    for (const item of this.orderItems(id)) {
      const group = this.itemGroup(); group.patchValue({product_id: item.product_id, quantity: item.quantity}); this.items.push(group);
    }
  }
  open(supplierId = 0, productId = 0): void {
    this.editingId.set(null);
    if (!this.canCreate()) return;
    const supplier = this.data.suppliers().some((row) => row.supplier_id === supplierId) ? supplierId : 0;
    const product = this.data.products().some((row) => row.product_id === productId) ? productId : 0;
    this.form.reset({
      supplier_id: supplier,
      order_date: localDate(),
      expected_delivery_date: "",
    });
    this.items.clear();
    const firstItem = this.itemGroup();
    firstItem.controls.product_id.setValue(product);
    this.items.push(firstItem);
    this.error.set("");
    this.formOpen.set(true);
  }

  viewOrder(id: number): void {
    this.selectedId.set(id);
    if (this.destroyRef.destroyed) return;
    afterNextRender(() => this.orderDetails()?.nativeElement.focus(), { injector: this.injector });
  }

  async save() {
    if (!this.canCreate()) return;
    this.error.set("");
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set(
        "Choose a supplier and products, enter an order date and positive whole-number quantities.",
      );
      return;
    }
    const v = this.form.getRawValue();
    if (v.expected_delivery_date && v.expected_delivery_date < v.order_date) {
      this.error.set("Expected delivery must be on or after the order date.");
      return;
    }
    this.saving.set(true);
    try {
      const draft = {...v, expected_delivery_date: v.expected_delivery_date || null};
      const id = this.editingId() === null ? await this.data.createOrder(draft) : await this.data.updateOrder(this.editingId()!, draft);
      this.status.set("");
      this.formOpen.set(false);
      this.viewOrder(id);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.saving.set(false);
    }
  }
  async transition(id: number, status: OrderStatus) {
    if (!this.canTransition()) return;
    this.saving.set(true);
    this.error.set("");
    try {
      await this.data.transitionOrder(id, status);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
