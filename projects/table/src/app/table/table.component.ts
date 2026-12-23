import { SelectionModel } from '@angular/cdk/collections';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  SecurityContext,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTable } from '@angular/material/table';
import { DraymanButton } from 'projects/shared/models/button-options';
import { Observable, Subject } from 'rxjs';
import { debounceTime, map, min, take, tap } from 'rxjs/operators';
import { generate } from 'shortid';

import {
  DraymanTable,
  DraymanTableButtonCell,
  DraymanTableCheckboxCell,
  DraymanTableColumn,
  DraymanTableDatepickerCell,
  DraymanTableFileUploaderCell,
  DraymanTableNumberFieldCell,
  DraymanTableProgressCell,
  DraymanTableRow,
  DraymanTableSelectCell,
  DraymanTableTextCell,
  DraymanTableTextFieldCell,
  DraymanTableTimepickerCell,
  DraymanToolbarButton,
  GridButtonCell,
  GridCellType,
  GridCheckboxCell,
  GridDatepickerCell,
  GridFileUploaderCell,
  GridNumberFieldCell,
  GridProgressCell,
  GridSelectCell,
  GridTextCell,
  GridTextFieldCell,
  GridTimepickerCell,
} from '../models/table-options';
import { DomSanitizer } from '@angular/platform-browser';

// The pager's place under the table, as .table-wrapper leaves it.
const PAGER_HEIGHT = 60;

// The most a row gives up of its height to fit the table's (squeeze).
const MAX_SQUEEZE = 8;

// What a search looks for in a cell: its text, or for a list or an object its JSON.
function searchText(value: any): string {
  const text = value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
  return text.trim().toLowerCase();
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// A number, or text that is only a number ("1200", "-3.5"); null for anything else.
function asNumber(value: any): number | null {
  if (typeof value === 'number') {
    return isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(value)) {
    return Number(value);
  }
  return null;
}

// The order of two cells' values in a sort: numbers (also written as text) by size, other text in natural order ("Row 2"
// before "Row 10"), and a missing or empty value last in either direction.
function compareCells(a: any, b: any, direction: 1 | -1): number {
  const empty = (value: any) => value === null || value === undefined || value === '';
  if (empty(a) || empty(b)) {
    return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1;
  }
  const [x, y] = [asNumber(a), asNumber(b)];
  if (x !== null && y !== null) {
    return (x - y) * direction;
  }
  return collator.compare(String(a), String(b)) * direction;
}

@Component({
  selector: 'drayman-table-internal',
  templateUrl: './table.component.html',
  styleUrls: ['./table.component.scss']
})
export class TableComponent implements OnInit, OnChanges, AfterViewInit, OnDestroy {

  @Input() title?: string;
  @Input() columns: DraymanTableColumn[];
  @Input() data: DraymanTableRow[];
  @Input() rowStyle?: any[];
  @Input() clickableRows?: boolean[];
  @Input() rowDrag?: boolean;
  @Input() search?: boolean;
  @Input() searchBarPosition?: 'left' | 'right' = 'left';
  @Input() pagination?: boolean;
  @Input() sort?: boolean;
  @Input() pageSize?: number;
  @Input() pageIndex?: number;
  @Input() itemCount?: number;
  @Input() pageSizeOptions?: number[];
  @Input() fitPageSize?: boolean;
  @Input() cellPadding?: number;
  @Input() edgePadding?: number;
  @Input() pinnedBackground?: string;
  @Input() initialSearchValue?: string;
  @Input() onCellButtonClick?: (data: {
    row: DraymanTableRow;
    field: string;
    rowIndex: number;
  }) => Promise<void>;
  @Input() onRowDragEnd?: (data: {
    row: DraymanTableRow;
    currentIndex: number;
    previousIndex: number;
  }) => Promise<void>;
  @Input() onPageChange?: (data: {
    pageIndex: number;
    pageSize: number;
  }) => Promise<void>;
  @Input() onSortChange?: (data: {
    field: string;
    direction: 'asc' | 'desc' | '';
  }) => Promise<void>;
  @Input() onCellValueChange?: (data: {
    row: DraymanTableRow;
    field: string;
    value: any;
    rowIndex: number;
  }) => Promise<void>;
  @Input() onToolbarItemValueChange?: (data: {
    value: any;
    itemDefinition: any;
  }) => Promise<void>;
  @Input() onCellClick?: (data: {
    row: DraymanTableRow;
    field: string;
    rowIndex: number;
  }) => Promise<void>;
  @Input() onCellDblClick?: (data: {
    row: DraymanTableRow;
    field: string;
    rowIndex: number;
  }) => Promise<void>;
  @Input() onSearchChange?: (data: {
    value: string
  }) => Promise<void>;
  @Input() disableInternalProcessing?: boolean;
  @Input() disableHeader?: boolean;
  @Input() disableToolbar?: boolean;
  @Input() select?: boolean;
  @Input() toolbarButtons?: DraymanToolbarButton[];
  @Input() toolbarItems?: any[];
  @Input() onToolbarButtonClick?: (data: {
    selectedRows: {
      row: DraymanTableRow;
      rowIndex: number;
    }[];
    buttonDefinition: DraymanToolbarButton;
  }) => Promise<void>;
  @Input() onSelectSearchChange?: (data: {
    row: DraymanTableRow;
    field: string;
    value: string;
    rowIndex: number;
  }) => Promise<void>;
  @Input() onCellFocus?: (data: {
    row: DraymanTableRow;
    field: string;
    rowIndex: number;
  }) => Promise<void>;
  @Input() onFileUpload?: (data: {
    row: DraymanTableRow;
    field: string;
    rowIndex: number;
  }, files: (File | any)[]) => Promise<string>;
  @Input() onRemoveUploadedFile?: (data: {
    row: DraymanTableRow;
    field: string;
    fileId: string;
    rowIndex: number;
  }) => Promise<string>;

  @ViewChild(MatTable, { static: true }) table: MatTable<any>;
  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator;
  @ViewChild(MatSort, { static: true }) matSort: MatSort;

  displayedColumns: string[] = [];
  visibleData: DraymanTableRow[] = [];
  searchControl = new FormControl('');
  loading = false;
  noRecordsCellStyle = {};
  // The click that waits to see whether a second one on its row makes it a double-click.
  waitingClick: { dataIndex: number; send: () => void; timer: any } | null = null;
  id = generate();
  dragDisabled = true;
  pageChange = new Subject();
  sortChange = new Subject();

  selection = new SelectionModel<DraymanTableRow>(true, []);
  // Whether every row of the page is selected: rows selected on other pages stay selected, but are not this page's.
  isAllSelected() {
    return this.visibleData.length > 0 && this.visibleData.every(row => this.selection.isSelected(row));
  }
  masterToggle() {
    this.isAllSelected() ?
      this.selection.deselect(...this.visibleData) :
      this.selection.select(...this.visibleData);
  }
  constructor(private elementRef: ElementRef, private ngZone: NgZone, private sanitizer: DomSanitizer) { }

  ngOnDestroy() {
    this.fitObserver?.disconnect();
    clearTimeout(this.fitTimer);
    clearTimeout(this.waitingClick?.timer);
    cancelAnimationFrame(this.squeezeFrame);
  }

  ngAfterViewInit() {
    this.ngZone.onMicrotaskEmpty
      .pipe(take(3))
      .subscribe(() => this.table.updateStickyColumnStyles())
    const body = this.elementRef.nativeElement.querySelector('.table-body');
    this.fitObserver = new ResizeObserver(() => { this.scheduleFit(); this.scheduleSqueeze(); });
    this.fitObserver.observe(body);
    // The rows' own size too: rows that come, go or change their height are fitted again (squeeze).
    this.fitObserver.observe(body.querySelector('table'));
  }

  // Rows that miss the table's height by a little (a card's author can't know the row heights, and guessed a few pixels short)
  // give up some of the space above and below their content, each as little as it can, at most MAX_SQUEEZE and none under
  // 4px, instead of scrolling for a sliver of padding. Rows that need more than that scroll as they did, and so does a row
  // whose rowStyle sets its height. Not for a table that pages to fit: its pages are sized to the room.
  private squeezeFrame = 0;
  // The rows squeeze() made shorter: each gets its own height back (none, or its rowStyle's) before the rows are measured again.
  private squeezedRows: HTMLElement[] = [];
  private scheduleSqueeze() {
    cancelAnimationFrame(this.squeezeFrame);
    this.ngZone.runOutsideAngular(() => this.squeezeFrame = requestAnimationFrame(() => this.squeeze()));
  }

  private squeeze() {
    const body: HTMLElement = this.elementRef.nativeElement.querySelector('.table-body');
    if (!body) {
      return;
    }
    const rows = Array.from(body.querySelectorAll<HTMLElement>('tr.mat-header-row, tr.mat-row'));
    body.classList.remove('rows-squeezed');
    const dataRows = rows.filter(row => row.classList.contains('mat-row'));
    this.squeezedRows.forEach(row => {
      row.style.removeProperty('height');
      this.applyStyle(row, this.rowStyle?.[dataRows.indexOf(row)]);
    });
    this.squeezedRows = [];
    const over = body.scrollHeight - body.clientHeight;
    // Too far over for MAX_SQUEEZE a row to help: the rows scroll, and aren't measured.
    if (over <= 0 || !body.clientHeight || (this.fitPageSize && this.pagination) || over > rows.length * MAX_SQUEEZE) {
      return;
    }
    // Each row's height now, and its least: its tallest cell's content with 4px above and below, or its height now when
    // its rowStyle sets one.
    const range = document.createRange();
    const sizes = rows.filter(row => row.offsetHeight > 0).map(row => {
      if (row.style.height) {
        return { row, height: row.offsetHeight, least: row.offsetHeight };
      }
      const content = Math.max(0, ...Array.from(row.children).map(cell => {
        range.selectNodeContents(cell);
        return range.getBoundingClientRect().height;
      }));
      return { row, height: row.offsetHeight, least: Math.max(row.offsetHeight - MAX_SQUEEZE, Math.ceil(content) + 8) };
    });
    const saved = (cut: number) => sizes.reduce((sum, size) => sum + Math.min(cut, Math.max(0, size.height - size.least)), 0);
    if (!sizes.length || saved(Infinity) < over) {
      return;
    }
    // The least cut every row takes (or as much as it has) that saves enough.
    let low = 0, high = MAX_SQUEEZE;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (saved(middle) >= over) high = middle; else low = middle + 1;
    }
    body.classList.add('rows-squeezed');
    this.squeezedRows = sizes.map(size => size.row);
    const apply = (cut: number) => sizes.forEach(size => size.row.style.height = `${Math.max(size.least, size.height - cut)}px`);
    apply(low);
    // Heights in fractions of a pixel round: a pixel more each until they fit.
    for (let more = 1; more <= 4 && body.scrollHeight > body.clientHeight; more++) {
      apply(low + more);
    }
  }

  // fitPageSize: as many rows as the table body holds under its header, by the tallest row shown, so no page scrolls. The same height and
  // rows give the same size, so a page that changes no height is never fitted again. Under one height and row count, a page size whose
  // rows were shown not to fit is never asked for again, so a page with one tall row can't flip the size back and forth. Rows the table
  // pages itself lift that cap once the rows that fit got shorter, or the first row that didn't fit is gone or changed so that,
  // measured off screen, it now fits after them: a live change that keeps the heights keeps the cap.
  private fitObserver: ResizeObserver;
  private fitTimer: any;
  private fitted: string = null;
  private fitBase: string = null;
  private fitCeiling = Infinity;
  // The page size fit last asked the server for, and the size the server showed then. That size isn't asked for again while
  // the server still shows the size it showed then: it answered with its own (a limit), and asking again would bring the
  // same answer. Once the server shows another size (it took the one asked for, or answers came in another order), the ask
  // is over, and fit asks again whenever the rows don't fit, as after the server went back to its own size.
  private fitAsked: { size: number; from: number } = null;
  // Why the cap was set: the first row that didn't fit and its place among the rows, and where the rows that fit started and how
  // tall they were together.
  private fitCause: { row: string; at: number; first: number; fitting: number; height: number } = null;
  allFit = false;

  private scheduleFit() {
    clearTimeout(this.fitTimer);
    if (this.fitPageSize && this.pagination) {
      // In Angular's zone: the ResizeObserver that calls this isn't patched, and a page drawn outside it isn't shown.
      this.fitTimer = setTimeout(() => this.ngZone.run(() => this.fit()), 50);
    } else {
      // Not fitting (any more): the pager shows again, and fitting turned back on starts afresh.
      this.allFit = false;
      this.fitted = this.fitBase = null;
      this.fitCeiling = Infinity;
      this.fitCause = null;
      this.fitAsked = null;
    }
  }

  private fit() {
    const body: HTMLElement = this.elementRef.nativeElement.querySelector('.table-body');
    const rows = Array.from(body?.querySelectorAll<HTMLElement>('tr.mat-row') || []).map(x => x.offsetHeight);
    if (!body || !rows.some(x => x > 0)) {
      return;
    }
    const header = body.querySelector<HTMLElement>('tr.mat-header-row');
    // The space without the pager: when every row fits there, the pager hides, so a short list never pages.
    const space = body.clientHeight - (this.disableHeader ? 0 : header?.offsetHeight || 0) + (this.allFit ? 0 : PAGER_HEIGHT);
    const rowHeight = Math.max(...rows);
    const total = this.paginator.length || 0;
    // Every row's height once all are shown; until then the tallest shown stands for the rest, so a list that fits by that
    // also fits when shown whole, and nothing switches back and forth.
    const shown = rows.reduce((sum, height) => sum + height, 0);
    const needed = rows.length >= total ? shown : shown + (total - rows.length) * rowHeight;
    const key = `${space}:${rowHeight}:${total}:${needed}`;
    if (key === this.fitted) {
      return;
    }
    this.fitted = key;
    const base = `${space}:${total}`;
    if (base !== this.fitBase || !this.fitCauseStands(rows, space, total)) {
      this.fitBase = base;
      this.fitCeiling = Infinity;
      this.fitCause = null;
    }
    // The whole list on one page, unless a page of that many rows was shown not to fit: the hidden rows were only
    // guessed as tall as the tallest shown.
    // A server that sends no itemCount leaves the length unknown (0): its rows never count as all.
    this.allFit = total > 0 && needed <= space && total < this.fitCeiling;
    let pageSize: number;
    if (this.allFit) {
      pageSize = Math.max(1, total);
    } else {
      const room = space - PAGER_HEIGHT;
      let used = 0, fitting = 0;
      for (const height of rows) {
        if (used + height > room) {
          break;
        }
        used += height;
        fitting++;
      }
      if (fitting < rows.length) {
        // The rows shown don't fit: as many of them as do, and never more than that again under this height, while the rows
        // that didn't fit stay as they are.
        if (fitting + 1 < this.fitCeiling) {
          this.fitCeiling = fitting + 1;
          this.fitCause = {
            row: JSON.stringify(this.visibleData[fitting]),
            at: this.firstShown() + fitting,
            first: this.firstShown(),
            fitting,
            height: used,
          };
        }
        pageSize = fitting;
      } else {
        // They fit: as many more as the room left holds, each as tall as the tallest shown.
        pageSize = rows.length + Math.floor((room - used) / rowHeight);
      }
      pageSize = Math.max(1, Math.min(pageSize, this.fitCeiling - 1));
    }
    const current = this.paginator.pageSize || pageSize;
    if (pageSize === current || (this.disableInternalProcessing && pageSize === this.fitAsked?.size && this.pageSize === this.fitAsked.from)) {
      return;
    }
    const pageIndex = this.allFit ? 0 : Math.floor(((this.paginator.pageIndex || 0) * current) / pageSize);
    this.paginator.pageSize = pageSize;
    this.paginator.pageIndex = pageIndex;
    if (this.disableInternalProcessing) {
      this.fitAsked = { size: pageSize, from: this.pageSize };
      // Without the loading cover: the user didn't ask for this page, and keeps working on the one shown.
      this.onPageChange?.({ pageIndex, pageSize });
    } else {
      this.renderVisibleData();
      // The new page is measured once drawn, as a new page from the server is.
      this.scheduleFit();
    }
  }

  // Whether what set the cap still holds for rows the table pages itself: the rows that fit, shown again from the same place, are
  // no shorter, and the first row that didn't fit still doesn't after them. From the server every page is new rows, so there the
  // cap stays, or the size would flip back and forth again.
  private fitCauseStands(heights: number[], space: number, total: number) {
    const cause = this.fitCause;
    if (!cause || this.disableInternalProcessing) {
      return true;
    }
    const samePlace = this.firstShown() === cause.first && heights.length >= cause.fitting;
    const used = samePlace ? heights.slice(0, cause.fitting).reduce((sum, height) => sum + height, 0) : cause.height;
    if (used < cause.height) {
      return false;
    }
    const row = this.processedRows()?.[cause.at];
    const json = JSON.stringify(row);
    if (json === cause.row) {
      return true;
    }
    // The row changed: it lifts the cap only if, measured where it doesn't show, it now fits after the rows that do.
    const height = row ? this.measureRow(row, cause.fitting) : null;
    const limit = cause.at + 1 >= total ? space : space - PAGER_HEIGHT;
    if (height != null && used + height <= limit) {
      return false;
    }
    cause.row = json;
    return true;
  }

  // The height a row would have on the page at rowIndex, measured in a hidden copy of the table that holds the page's rows too, so
  // its columns size as they would with the row shown: the cells' padding and style and the row's rowStyle. Only text cells are
  // measured; null for a row with another kind of cell.
  private measureRow(row: DraymanTableRow, rowIndex: number): number | null {
    const live: HTMLElement = this.elementRef.nativeElement.querySelector('.table-body tr.mat-row');
    const table = live?.closest('table');
    const columns = this.columns || [];
    const offset = (live?.children.length || 0) - columns.length;
    if (!table || offset < 0) {
      return null;
    }
    const tr = live.cloneNode(true) as HTMLElement;
    tr.removeAttribute('style');
    this.applyStyle(tr, this.rowStyle?.[rowIndex]);
    for (let columnIndex = 0; columnIndex < columns.length; columnIndex++) {
      const cell: any = { ...columns[columnIndex], ...row[columns[columnIndex].field] };
      if (cell.type && cell.type !== 'text') {
        return null;
      }
      const td = tr.children[offset + columnIndex] as HTMLElement;
      td.removeAttribute('style');
      td.style.paddingLeft = `${this.padLeft(columnIndex)}px`;
      const right = this.padRight(columnIndex);
      if (right != null) {
        td.style.paddingRight = `${right}px`;
      }
      this.applyStyle(td, cell.style);
      const text = document.createTextNode(cell.value == null ? '' : String(cell.value));
      td.textContent = '';
      if (cell.lines) {
        const clamped = document.createElement('span');
        Array.from(td.attributes).filter(x => x.name.startsWith('_ngcontent')).forEach(x => clamped.setAttribute(x.name, ''));
        clamped.className = 'clamped-text';
        clamped.style.setProperty('-webkit-line-clamp', String(cell.lines));
        clamped.appendChild(text);
        td.appendChild(clamped);
      } else {
        td.appendChild(text);
      }
    }
    const probe = table.cloneNode(true) as HTMLElement;
    Object.assign(probe.style, { position: 'absolute', left: '0', top: '0', visibility: 'hidden', pointerEvents: 'none', width: `${table.offsetWidth}px` });
    probe.querySelector('tr.mat-row').parentElement.appendChild(tr);
    table.parentElement.appendChild(probe);
    const height = tr.offsetHeight;
    probe.remove();
    return height;
  }

  // A style object set as ngStyle sets it: a unit after a dot ('height.px': 64) and dashed or camel-case names.
  private applyStyle(element: HTMLElement, style: { [key: string]: any }) {
    for (const [key, value] of Object.entries(style || {})) {
      const [name, unit] = key.split('.');
      const set = value != null && unit ? `${value}${unit}` : value;
      if (name.includes('-')) {
        element.style.setProperty(name, set == null ? '' : String(set));
      } else {
        element.style[name] = set ?? '';
      }
    }
  }

  private firstShown() {
    return (this.paginator.pageIndex || 0) * (this.paginator.pageSize || 0);
  }

  loadingPipe() {
    return (source: Observable<{ actionName: string, parameters: any }>) => {
      return source.pipe(
        tap(() => this.loading = true),
        debounceTime(500),
        tap(({ actionName, parameters }) => {
          // Rows the table pages, sorts and searches itself show the new page, order or search at once; the handler, if
          // any, hears of it too. From the server, the handler brings the rows.
          if (!this.disableInternalProcessing) {
            this.renderVisibleData();
            // Another page, order or search: its rows are measured once drawn.
            this.scheduleFit();
          }
          if (this[actionName]) {
            this[actionName](parameters).then((x) => {
              this.loading = false
            });
          } else {
            this.loading = false;
          }
        })
      );
    }
  }

  ngOnInit() {
    this.pageChange.pipe(
      map(() => ({
        actionName: 'onPageChange',
        parameters: {
          pageIndex: this.paginator.pageIndex,
          pageSize: this.paginator.pageSize,
        }
      })),
      this.loadingPipe()
    ).subscribe();
    this.sortChange.pipe(
      map(() => ({
        actionName: 'onSortChange',
        parameters: {
          field: this.matSort.active,
          direction: this.matSort.direction,
        }
      })),
      this.loadingPipe()
    ).subscribe();
    this.searchControl.valueChanges.pipe(
      // A new search starts from its first page: the page that was open may not exist among the rows it finds.
      tap(() => {
        if (!this.disableInternalProcessing) {
          this.paginator.pageIndex = 0;
        }
      }),
      map(() => ({
        actionName: 'onSearchChange',
        parameters: {
          value: this.searchControl.value,
        }
      })),
      this.loadingPipe(),
    ).subscribe();
    this.selection.changed.subscribe(() => this.renderGrid());
  }

  // A cell's space left and right: cellPadding, with edgePadding at the table's two edges (after the selection
  // column, if any, which keeps its 20px).
  padLeft(columnIndex: number): number {
    if (columnIndex === 0 && this.select) return 20;
    if (columnIndex === 0 && this.edgePadding != null) return this.edgePadding;
    return this.cellPadding ?? 5;
  }

  padRight(columnIndex: number): number | null {
    if (columnIndex === (this.columns?.length || 0) - 1 && this.edgePadding != null) return this.edgePadding;
    return this.cellPadding ?? null;
  }

  // A pinned cell covers what scrolls under it, so it needs a colour: its own, else its row's, else pinnedBackground.
  pinnedCellBackground(rowIndex: number, columnIndex: number): string {
    const own = this.grid[rowIndex]?.[columnIndex]?.style;
    const row = this.rowStyle?.[rowIndex];
    const colour = (style: any) => style?.background || style?.backgroundColor || style?.['background-color'];
    return colour(own) || colour(row) || this.pinnedBackground;
  }

  trackByFn(index, item) {
    return item?._id?.value || index;
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes.initialSearchValue?.firstChange) {
      this.searchControl.setValue(this.initialSearchValue, { emitEvent: false });
    }
    this.renderVisibleData();
    this.displayedColumns = [
      ...(this.rowDrag ? ['__drag_handle__'] : []),
      ...(this.select ? ['__select__'] : []),
      ...this.columns?.map(x => x.field) || []
    ];
    this.paginator.pageSizeOptions = this.pageSizeOptions || [5, 10, 25, 100];
    this.selection.clear();
    if (this.disableInternalProcessing && this.fitAsked && this.pageSize !== this.fitAsked.from) {
      this.fitAsked = null;
    }
    this.fitted = null;
    this.scheduleFit();
  }

  onTableRowDragEnd(event: CdkDragDrop<DraymanTableRow[]>) {
    const data = event.item.data;
    if (this.onRowDragEnd) {
      this.onRowDragEnd({
        row: event.item.data,
        currentIndex: event.currentIndex,
        previousIndex: event.previousIndex,
      });
    }
    // The rows move on the page only: data stays as given, so a moved row's events still name its place there.
    const prevIndex = this.visibleData.findIndex((d) => d === data);
    this.visibleData = [...this.visibleData];
    moveItemInArray(this.visibleData, prevIndex, event.currentIndex);
    moveItemInArray(this.dataIndexes, prevIndex, event.currentIndex);
    this.renderGrid();
    this.table.renderRows();
  }

  // Whether a click on a row does something: only then does it send an event, and the row show a hand and a hover colour.
  rowClickable(rowIndex: number): boolean {
    return !!(this.onCellClick || this.onCellDblClick) && (this.clickableRows ? !!this.clickableRows[this.rowDataIndex(rowIndex)] : true);
  }

  // The place in data of the row shown at rowIndex: clickableRows goes by it, so a totals row stays unclickable on any page,
  // order or search the table makes itself. From the server, data is the page.
  private dataIndexes: number[] = [];
  rowDataIndex(rowIndex: number): number {
    return this.dataIndexes[rowIndex] ?? rowIndex;
  }

  onTableCellClick(event: MouseEvent, rowIndex, field: string) {
    // Using a button or a field in a cell is no click on the row.
    if (!this.rowClickable(rowIndex) || (event.target as Element).closest('.cell-control')) {
      return;
    }
    // The row and its place as they are at the click, also when an answer to a click waits for a second one.
    const dataIndex = this.rowDataIndex(rowIndex);
    const row = this.visibleData[rowIndex];
    // Without a double-click handler a click needn't wait to see whether a second one follows, and a double-click's
    // second click is not a click of its own.
    if (!this.onCellDblClick) {
      if (event.detail < 2) {
        this.onCellClick?.({ field, rowIndex: dataIndex, row });
      }
      return;
    }
    const waiting = this.waitingClick;
    clearTimeout(waiting?.timer);
    if (waiting?.dataIndex === dataIndex) {
      this.waitingClick = null;
      this.onCellDblClick({ field, rowIndex: dataIndex, row });
      return;
    }
    // A click on another row is no second click: the one that waited goes first.
    waiting?.send();
    const send = () => {
      this.waitingClick = null;
      this.onCellClick?.({ field, rowIndex: dataIndex, row });
    };
    this.waitingClick = { dataIndex, send, timer: setTimeout(send, 400) };
  }

  // The rows the table pages itself, searched and sorted, before paging. The rows given stay in their order, so a sort
  // that is cleared shows them as given again.
  private processedRows() {
    let rows = this.data;
    if (this.search) {
      const searchValue = (this.searchControl.value || '').trim().toLowerCase();
      rows = rows?.filter(x => Object.keys(x).some(key => searchText(x[key]?.value).includes(searchValue)));
    }
    if (this.matSort.active && this.matSort.direction) {
      const field = this.matSort.active;
      const direction = this.matSort.direction === 'asc' ? 1 : -1;
      rows = rows && [...rows].sort((a, b) => compareCells(a[field]?.value, b[field]?.value, direction));
    }
    return rows;
  }

  renderVisibleData() {
    let newVisibleData = this.data;
    if (!this.disableInternalProcessing) {
      newVisibleData = this.processedRows();
      if (this.pagination) {
        this.paginator.length = newVisibleData.length;
        const pageSize = this.paginator.pageSize || 5;
        // Never past the last page, as when fewer rows come than the open page needs: its rows would be none.
        const pageIndex = Math.min(this.paginator.pageIndex || 0, Math.max(0, Math.ceil(newVisibleData.length / pageSize) - 1));
        this.paginator.pageIndex = pageIndex;
        newVisibleData = newVisibleData.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
      }
    } else {
      if (this.pagination) {
        this.paginator.length = this.itemCount;
        // A server that takes the size fit asked for without sending pageSize back shows that size.
        this.paginator.pageSize = this.pageSize ?? (this.fitPageSize ? this.fitAsked?.size : undefined);
        this.paginator.pageIndex = this.pageIndex;
      }
    }
    this.visibleData = newVisibleData;
    const places = new Map((this.data || []).map((row, index) => [row, index] as [DraymanTableRow, number]));
    this.dataIndexes = (newVisibleData || []).map((row, index) => places.get(row) ?? index);
    this.renderGrid();
  }

  get rowDragEnabled() {
    return this.rowDrag &&
      !this.pagination &&
      !this.search &&
      !this.sort;
  }

  toolbarItemsTrackByFn(index, item) {
    return item?.options?.label || item?.options?.icon || index;
  }

  grid: GridCellType[][] = [];

  currentToolbarButtons: {
    options: DraymanButton;
  }[] = [];
  currentToolbarItems: {
    options: any;
    type: any;
  }[] = [];
  renderGrid() {
    const newGrid: GridCellType[][] = [];
    for (let rowIndex = 0; rowIndex < this.visibleData.length; rowIndex++) {
      const row: GridCellType[] = [];
      // Events name the row by its place in data, not on the page.
      const dataIndex = this.rowDataIndex(rowIndex);
      const shownRow = this.visibleData[rowIndex];
      for (let columnIndex = 0; columnIndex < this.columns?.length; columnIndex++) {
        const field = this.columns[columnIndex].field;
        const cell = { ...this.columns[columnIndex], ...this.visibleData[rowIndex][field] };
        if (cell) {
          if (cell.type === 'button') {
            const buttonCell = cell as DraymanTableButtonCell;
            row.push({
              type: 'button',
              style: cell.style,
              options: {
                label: buttonCell.value,
                disabled: buttonCell.disabled,
                icon: buttonCell.icon,
                imgUrl: buttonCell.imgUrl,
                buttonStyle: buttonCell.buttonStyle,
                tooltip: buttonCell.tooltip,
                view: buttonCell.view,
                onClick: this.onCellButtonClick ? async () => {
                  return this.onCellButtonClick({
                    row: shownRow,
                    field,
                    rowIndex: dataIndex,
                  });
                } : null,
              } as DraymanButton,
            } as GridButtonCell);
          } else if (cell.type === 'text-field') {
            const textFieldCell = cell as DraymanTableTextFieldCell;
            row.push({
              type: 'text-field',
              style: cell.style,
              options: {
                value: textFieldCell.value,
                error: textFieldCell.error,
                disabled: textFieldCell.disabled,
                updateOnBlur: textFieldCell.updateOnBlur,
                appearance: 'standard',
                suggestions: textFieldCell.suggestions,
                suggestionsPanelWidth: textFieldCell.suggestionsPanelWidth,
                mask: textFieldCell.mask,
                type: textFieldCell.inputType,
                onFocus: this.onCellFocus ? async () => {
                  return this.onCellFocus({
                    row: shownRow,
                    field,
                    rowIndex: dataIndex,
                  });
                } : null,
                onValueChange: this.onCellValueChange ? async ({ value }) => {
                  return this.onCellValueChange({
                    row: shownRow,
                    field,
                    value,
                    rowIndex: dataIndex,
                  });
                } : null,
              },
            } as GridTextFieldCell);
          } else if (cell.type === 'number-field') {
            const numberFieldCell = cell as DraymanTableNumberFieldCell;
            row.push({
              type: 'number-field',
              style: cell.style,
              options: {
                value: numberFieldCell.value,
                error: numberFieldCell.error,
                disabled: numberFieldCell.disabled,
                updateOnBlur: numberFieldCell.updateOnBlur,
                appearance: 'standard',
                suggestions: numberFieldCell.suggestions,
                suggestionsPanelWidth: numberFieldCell.suggestionsPanelWidth,
                onFocus: this.onCellFocus ? async () => {
                  return this.onCellFocus({
                    row: shownRow,
                    field,
                    rowIndex: dataIndex,
                  });
                } : null,
                onValueChange: this.onCellValueChange ? async ({ value }) => {
                  return this.onCellValueChange({
                    row: shownRow,
                    field,
                    value,
                    rowIndex: dataIndex,
                  });
                } : null,
              },
            } as GridNumberFieldCell);
          } else if (cell.type === 'select') {
            const selectCell = cell as DraymanTableSelectCell;
            row.push({
              type: 'select',
              style: cell.style,
              options: {
                disabled: selectCell.disabled,
                error: selectCell.error,
                value: selectCell.value,
                options: selectCell.options,
                appearance: 'standard',
                multiple: selectCell.multiple,
                onValueChange: this.onCellValueChange ? async ({ value }) => {
                  return this.onCellValueChange({
                    row: shownRow,
                    field,
                    value,
                    rowIndex: dataIndex,
                  });
                } : null,
                onSearchChange: this.onSelectSearchChange ? async ({ value }) => {
                  return this.onSelectSearchChange({
                    row: shownRow,
                    field,
                    value,
                    rowIndex: dataIndex,
                  });
                } : null,
              },
            } as GridSelectCell);
          } else if (cell.type === 'file-uploader') {
            const fileUploaderCell = cell as DraymanTableFileUploaderCell;
            row.push({
              type: 'file-uploader',
              style: cell.style,
              options: {
                allowMultiple: fileUploaderCell.allowMultiple,
                initialFiles: fileUploaderCell.initialFiles || [],
                onUpload: this.onFileUpload ? async (data, files) => {
                  return this.onFileUpload({
                    row: shownRow,
                    field,
                    rowIndex: dataIndex,
                  }, files);
                } : null,
                onRemoveUploaded: this.onRemoveUploadedFile ? async ({ fileId }) => {
                  return this.onRemoveUploadedFile({
                    row: shownRow,
                    field,
                    fileId: fileId,
                    rowIndex: dataIndex,
                  });
                } : null,
              },
            } as GridFileUploaderCell);
          } else if (cell.type === 'checkbox') {
            const checkboxFieldCell = cell as DraymanTableCheckboxCell;
            row.push({
              type: 'checkbox',
              style: cell.style,
              options: {
                value: checkboxFieldCell.value,
                disabled: checkboxFieldCell.disabled,
                onValueChange: this.onCellValueChange ? async ({ value }) => {
                  return this.onCellValueChange({
                    row: shownRow,
                    field,
                    value,
                    rowIndex: dataIndex,
                  });
                } : null,
              },
            } as GridCheckboxCell);
          } else if (cell.type === 'datepicker') {
            const datepickerFieldCell = cell as DraymanTableDatepickerCell;
            row.push({
              type: 'datepicker',
              style: cell.style,
              options: {
                value: datepickerFieldCell.value,
                error: datepickerFieldCell.error,
                disabled: datepickerFieldCell.disabled,
                appearance: 'standard',
                dateFormat: datepickerFieldCell.dateFormat,
                showTodayButton: datepickerFieldCell.showTodayButton,
                onValueChange: this.onCellValueChange ? async ({ value }) => {
                  return this.onCellValueChange({
                    row: shownRow,
                    field,
                    value,
                    rowIndex: dataIndex,
                  });
                } : null,
              },
            } as GridDatepickerCell);
          } else if (cell.type === 'progress') {
            const progressFieldCell = cell as DraymanTableProgressCell;
            row.push({
              type: 'progress',
              style: progressFieldCell.style,
              value: progressFieldCell.value,
              label: progressFieldCell.barLabel,
              labelStyle: progressFieldCell.labelStyle,
              barStyle: progressFieldCell.barStyle,
            } as GridProgressCell);
          } else if (cell.type === 'timepicker') {
            const timepickerFieldCell = cell as DraymanTableTimepickerCell;
            row.push({
              type: 'timepicker',
              style: cell.style,
              options: {
                value: timepickerFieldCell.value,
                error: timepickerFieldCell.error,
                disabled: timepickerFieldCell.disabled,
                appearance: 'standard',
                showNowButton: timepickerFieldCell.showNowButton,
                onValueChange: this.onCellValueChange ? async ({ value }) => {
                  return this.onCellValueChange({
                    row: shownRow,
                    field,
                    value,
                    rowIndex: dataIndex,
                  });
                } : null,
              },
            } as GridTimepickerCell);
          } else {
            const textCell = cell as DraymanTableTextCell;
            row.push({
              type: 'text',
              style: cell.style,
              value: textCell.value,
              lines: textCell.lines,
            } as GridTextCell);
          }
        } else {
          row.push({
            type: 'text',
            style: cell.style,
            value: null,
          } as GridTextCell);
        }
      }
      newGrid.push(row);
    }
    this.grid = newGrid;
    if (this.toolbarItems?.length) {
      this.currentToolbarButtons = [];
      const items = [];
      for (let item of this.toolbarItems) {
        if (item.type === 'button') {
          const button = item.options as DraymanToolbarButton;
          if (!button.selectionButton || this.selection.hasValue()) {
            const draymanButton: DraymanButton = {
              disabled: button.disabled,
              icon: button.icon,
              imgUrl: button.imgUrl,
              label: button.label,
              buttonStyle: button.buttonStyle,
              tooltip: button.tooltip,
              view: button.view,
              onClick: this.onToolbarButtonClick ? async () => {
                return this.onToolbarButtonClick({
                  selectedRows: this.selection.selected.map(x => ({
                    row: x,
                    rowIndex: this.data.indexOf(x),
                  })),
                  buttonDefinition: button,
                });
              } : null,
            };
            items.push({ type: 'button', options: draymanButton });
          }
        } else if (item.type === 'text') {
          const text = item.options as any;
          items.push({
            type: 'text',
            options: {
              style: text.style,
              // Its HTML with what could run code taken out (scripts, event handlers); harmless markup stays.
              value: this.sanitizer.sanitize(SecurityContext.HTML, text.value) ?? ''
            },
          });
        } else if (item.type === 'slider') {
          const slider = item.options as any;
          items.push({
            type: 'slider',
            options: {
              value: slider.value,
              label: slider.label,
              disabled: slider.disabled,
              min: slider.min,
              max: slider.max,
              step: slider.step,
              enableThumbLabel: slider.enableThumbLabel,
              tickInterval: slider.tickInterval,
              color: slider.color,
              alwaysOnThumb: slider.alwaysOnThumb,
              onValueChange: this.onToolbarItemValueChange ? async ({ value }) => {
                return this.onToolbarItemValueChange({
                  value,
                  itemDefinition: slider,
                });
              } : null,
            },
          });
        } else if (item.type === 'text-field') {
          const textField = item.options as any;
          items.push({
            type: 'text-field',
            options: {
              onValueChange: this.onToolbarItemValueChange ? async ({ value }) => {
                return this.onToolbarItemValueChange({
                  value,
                  itemDefinition: textField,
                });
              } : null,
              value: textField.value,
              label: textField.label,
              disabled: textField.disabled,
              helpText: textField.helpText,
              error: textField.error,
              updateOnBlur: textField.updateOnBlur,
              suggestions: textField.suggestions,
              suggestionsPanelWidth: textField.suggestionsPanelWidth,
              mask: textField.mask,
              suffix: textField.suffix,
            },
          });
        }
        this.currentToolbarItems = items;
      }
    } else {
      this.currentToolbarItems = [];
      const buttons: {
        options: DraymanButton;
      }[] = [];
      for (let button of (this.toolbarButtons || [])) {
        if (!button.selectionButton || this.selection.hasValue()) {
          const draymanButton: {
            options: DraymanButton;
          } = {
            options: {
              disabled: button.disabled,
              icon: button.icon,
              imgUrl: button.imgUrl,
              label: button.label,
              buttonStyle: button.buttonStyle,
              tooltip: button.tooltip,
              view: button.view,
              onClick: this.onToolbarButtonClick ? async () => {
                return this.onToolbarButtonClick({
                  selectedRows: this.selection.selected.map(x => ({
                    row: x,
                    rowIndex: this.data.indexOf(x),
                  })),
                  buttonDefinition: button,
                });
              } : null,
            },
          };
          buttons.push(draymanButton);
        }
      }
      this.currentToolbarButtons = buttons;
    }
  }
}