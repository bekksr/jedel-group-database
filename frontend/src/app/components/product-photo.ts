import { Component, computed, input, signal } from '@angular/core';
import { catalogPhoto } from '../core/data/catalog-photos';

@Component({
  selector: 'app-product-photo',
  template: `
    @if (source(); as photo) {
      @if (failedSource() !== photo) {
        <img [src]="photo" alt="" loading="lazy" decoding="async" (error)="failedSource.set(photo)">
      }
    }
  `,
  styles: `
    :host { display: contents; }
    img {
      display: block;
      box-sizing: border-box;
      width: 100%;
      aspect-ratio: 16 / 10;
      object-fit: contain;
      background: #f6f8fa;
      border: 1px solid var(--line);
      border-radius: 9px;
      margin-bottom: 14px;
    }
  `,
})
export class ProductPhoto {
  readonly name = input.required<string>();
  readonly photoUrl = input<string | null | undefined>(undefined);
  protected readonly source = computed(() => {
    const uploaded = this.photoUrl();
    if (uploaded && this.failedSource() !== uploaded) return uploaded;
    const fallback = catalogPhoto(this.name());
    return fallback && this.failedSource() !== fallback ? fallback : undefined;
  });
  protected readonly failedSource = signal<string | undefined>(undefined);
}
