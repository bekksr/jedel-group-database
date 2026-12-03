import { Injectable } from '@angular/core';

@Injectable({providedIn: 'root'})
export class CsvExport {
  download(filename: string, columns: string[], rows: unknown[][]): void {
    const quote = (value: unknown) => {
      let text = String(value ?? '');
      if (/^[\s\u0000-\u001f]*[=+@\-]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const csv = '\uFEFF' + [columns, ...rows].map(row => row.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
