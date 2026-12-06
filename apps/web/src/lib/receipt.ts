import { formatMoney } from '@pos/shared';

export interface ReceiptLineItem {
  name: string;
  quantity: number;
  unitCode: string;
  unitPriceMinor: number;
  totalMinor: number;
}

export interface ReceiptData {
  storeName: string;
  storeAddress?: string;
  storePhone?: string;
  storeTaxNumber?: string;
  receiptHeader?: string;
  receiptFooter?: string;
  invoiceNumber: string;
  dateTime: string;
  cashierName: string;
  customerName: string;
  currency: string;
  decimals: number;
  items: ReceiptLineItem[];
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  tenderedMinor: number;
  changeMinor: number;
  isCopy?: boolean;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildThermalReceiptHtml(data: ReceiptData): string {
  const fmt = (minor: number) => formatMoney(minor, data.currency, data.decimals);

  const itemsHtml = data.items
    .map(
      (item) => `
      <tr>
        <td colspan="2" style="padding-top:4px;font-weight:600;">${escapeHtml(item.name)}</td>
      </tr>
      <tr>
        <td style="padding-bottom:4px;color:#333;">${item.quantity} ${escapeHtml(item.unitCode)} x ${fmt(item.unitPriceMinor)}</td>
        <td style="padding-bottom:4px;text-align:right;font-weight:600;">${fmt(item.totalMinor)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${escapeHtml(data.invoiceNumber)}</title>
  <style>
    @page { size: 80mm auto; margin: 3mm; }
    * { box-sizing: border-box; }
    body {
      width: 74mm;
      margin: 0 auto;
      padding: 4px 0;
      font-family: 'Courier New', Courier, monospace;
      font-size: 12px;
      line-height: 1.35;
      color: #000;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    .row { display: flex; justify-content: space-between; margin: 2px 0; }
    .total-row { font-size: 15px; font-weight: 700; margin: 4px 0; }
    .copy-badge {
      border: 1px solid #000;
      display: inline-block;
      padding: 2px 8px;
      font-weight: 700;
      margin-bottom: 6px;
    }
  </style>
</head>
<body>
  <div class="center">
    ${data.isCopy ? '<div class="copy-badge">*** COPY ***</div>' : ''}
    <div class="bold" style="font-size:15px;">${escapeHtml(data.storeName)}</div>
    ${data.storeAddress ? `<div>${escapeHtml(data.storeAddress)}</div>` : ''}
    ${data.storePhone ? `<div>Tel: ${escapeHtml(data.storePhone)}</div>` : ''}
    ${data.storeTaxNumber ? `<div>Tax ID: ${escapeHtml(data.storeTaxNumber)}</div>` : ''}
    ${data.receiptHeader ? `<div style="margin-top:4px;white-space:pre-line;">${escapeHtml(data.receiptHeader)}</div>` : ''}
  </div>

  <div class="divider"></div>

  <div class="row"><span>Invoice:</span><span class="bold">${escapeHtml(data.invoiceNumber)}</span></div>
  <div class="row"><span>Date:</span><span>${escapeHtml(data.dateTime)}</span></div>
  <div class="row"><span>Cashier:</span><span>${escapeHtml(data.cashierName)}</span></div>
  <div class="row"><span>Customer:</span><span>${escapeHtml(data.customerName)}</span></div>

  <div class="divider"></div>

  <table>
    <tbody>
      ${itemsHtml}
    </tbody>
  </table>

  <div class="divider"></div>

  <div class="row"><span>Subtotal</span><span>${fmt(data.subtotalMinor)}</span></div>
  <div class="row"><span>Tax</span><span>${fmt(data.taxMinor)}</span></div>
  <div class="row total-row"><span>TOTAL</span><span>${fmt(data.totalMinor)}</span></div>

  <div class="divider"></div>

  <div class="row"><span>Cash Paid</span><span>${fmt(data.tenderedMinor)}</span></div>
  <div class="row bold"><span>Change</span><span>${fmt(data.changeMinor)}</span></div>

  <div class="divider"></div>

  <div class="center" style="margin-top:6px;white-space:pre-line;">
    ${escapeHtml(data.receiptFooter || 'Thank you for your business!')}
  </div>
</body>
</html>`;
}

export function printThermalReceipt(data: ReceiptData): void {
  const html = buildThermalReceiptHtml(data);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');

  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 2000);
  }, 150);
}
