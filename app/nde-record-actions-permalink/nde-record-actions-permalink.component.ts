//this component add permalink button in result records buttons
import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { Subject, firstValueFrom, Observable, timer } from 'rxjs';
import {
  distinctUntilChanged,
  map,
  takeUntil,
  filter,
  take,
  timeout
} from 'rxjs/operators';
import { Store } from '@ngrx/store';
import { NdeCustomPermalinkDialogComponent } from '../nde-custom-permalink-dialog/nde-custom-permalink-dialog.component';
import { selectRouterUrl, selectQueryParams } from '../utils/fullDisplayRecordSelector';
import { MatTooltipModule } from '@angular/material/tooltip';

// Suggerito: definire un'interfaccia minima anziché `any`

interface PermalinkService {
  shortPermalink?: (item: { pnx: unknown; context: unknown }) => Observable<string>;
  // opzionale, non documentato ufficialmente
  shortPermalinkFromParams?: (args: Record<string, unknown>) => Observable<string>;
}

interface HostComponentLike {
  searchResult?: {
    pnx?: unknown;
    context?: unknown;
  };
  recordActionsService?: {
    printAction?: {
      permalinkService?: PermalinkService;
    };
  };
}


@Component({
  selector: 'custom-nde-record-actions-permalink',
  standalone: true,
  imports: [MatIconModule, CommonModule, MatTooltipModule], // Rimuovi se non usati nel template
  templateUrl: './nde-record-actions-permalink.component.html',
  styleUrl: './nde-record-actions-permalink.component.scss'
})
export class NdeRecordActionsPermalinkComponent {

  @Input() hostComponent!: HostComponentLike;
  @Input() tooltip: string = 'Permalink';
  
  private readonly store = inject(Store);
  private readonly dialog = inject(MatDialog);
  private permalinkRequest?: Promise<string | undefined>;

  private destroy$ = new Subject<void>();

  permalink = '';
  docid = '';
  recordContext = false;
  
// Seleziona direttamente il docid e evita switchMap.
  private readonly docid$ = this.store.select(selectQueryParams).pipe(
    map((params: any) => params['docid'] ?? ''),
    distinctUntilChanged()
  );
  

  readonly routerUrl$ = this.store.select(selectRouterUrl);

  ngOnInit() {
    this.docid$
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: newDocid => {
          if (newDocid && newDocid !== this.docid) {
            this.docid = newDocid;
            this.permalink = ''; // reset per rigenerare
          }
        },
        error: (err) => {
          // sostituisci con un logger se disponibile
          console.warn('[Permalink] Errore nel flusso docid.');
        }
      });

  }

  
  ngOnDestroy(): void {

    this.destroy$.next();
    this.destroy$.complete();
  }

  
  async openPermalink(): Promise<void> {
    if (!this.permalink) {
      const short = await this.getOrCreatePermalink();

      if (short && this.isValidUrl(short)) {
        this.permalink = short;
      }
    }

    if (!this.permalink) {
      console.warn('[Permalink] Impossibile generare il permalink.');
      return;
    }

    this.dialog.open(NdeCustomPermalinkDialogComponent, {
      width: '560px',
      autoFocus: false,
      data: { permalink: this.permalink }
    });
  }


  /**
   * Recupera il Doc da hostComponent (mmsRecord o itemResult)
   */
  private resolveDocFromHost(): { pnx: unknown; context: unknown } | undefined {
    const c = this.hostComponent?.searchResult;
    if (!c) return undefined;
    const hasPnx = typeof c.pnx !== 'undefined';
    const hasContext = typeof c.context !== 'undefined';
    return hasPnx && hasContext ? { pnx: c.pnx!, context: c.context! } : undefined;
  }


  private getOrCreatePermalink(): Promise<string | undefined> {
    if (this.permalink) {
      return Promise.resolve(this.permalink);
    }

    if (!this.permalinkRequest) {
      this.permalinkRequest = this.getShortPermalinkFromService()
        .finally(() => {
          this.permalinkRequest = undefined;
        });
    }

    return this.permalinkRequest;
  }
  
  private async getShortPermalinkFromService():
    Promise<string | undefined> {
    try {
      const ps = await this.waitForPermalinkService();
      const item = this.resolveDocFromHost();

      if (!item || !ps.shortPermalink) {
        return undefined;
      }

      return await firstValueFrom(ps.shortPermalink(item));
    } catch {
      return undefined;
    }
  } 

  //per non far comparire il bottone nella header del menù a scomparsa per smartphone:
  ngOnChanges() {
    this.recordContext = !!this.resolveDocFromHost();
  }


  private isValidUrl(url: string): boolean {
    try { new URL(url); return true; } catch { return false; }
  }
  

  
  private waitForPermalinkService(): Promise<PermalinkService> {
    return firstValueFrom(
      timer(0, 200).pipe(
        map(() =>
          this.hostComponent
            ?.recordActionsService
            ?.printAction
            ?.permalinkService
        ),
        filter(
          (ps): ps is PermalinkService =>
            !!ps && typeof ps.shortPermalink === 'function'
        ),
        take(1),
        timeout({ first: 10000 }),
        takeUntil(this.destroy$)
      )
    );
  }

}
