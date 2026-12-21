//this component orders the list of libraries in ILL form and hide citationType 
// and remove some libraries from library list in purchase form  
import { Component, Input, DestroyRef, inject} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, Validators } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'custom-nde-form-request-custom',
  standalone: true,
  imports: [],
  templateUrl: './nde-form-request-custom.component.html',
  styleUrl: './nde-form-request-custom.component.scss'
})
export class NdeFormRequestCustomComponent {
  private citationObserver?: MutationObserver;
  private citationTimeout?: any;
  constructor(private translate: TranslateService) {}
  @Input() hostComponent!: any;
  private destroyRef = inject(DestroyRef);

  ngAfterViewInit(): void {
    const field = this.hostComponent?.field;
    const form: FormGroup = this.hostComponent?.form;
    const key = field?.key;

    if (!field || !key) return;

    switch (key) {

      case 'citationType':
        this.removeCitationTypeField();
        break;

      case 'owner':
        if (!form) return;

        // Mantiene il placeholder iniziale
        field.defaultValue = null;

        // Gestione originale del campo ILL
        this.setupOwnerField(field, form);

        // Aggiorna il testo informativo al cambio lingua
        this.translate.onLangChange
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe(() => {
            setTimeout(() => this.addOwnerHelpText(), 50);
          });

        this.addOwnerHelpText();
        break;

      case 'purchaseRequestLibrary':
        // Filtra le biblioteche nel modulo acquisti
        this.filterPurchaseLibraries(field);
        break;
    }
  }
  /** 🔹 Rimuove completamente il blocco citationType via DOM (incluso divider) */
  private removeCitationTypeField() {
    const removeCitationType = () => {
      const citationField = document.querySelector(
        'formly-field[data-qa="almaPurchaseRequest.citationType"]'
      );
      if (!citationField) return;

      const formlyGroup = citationField.closest('formly-group.radio-buttons-wrapper');
      const topLevelField = formlyGroup?.closest('formly-field');

      if (topLevelField) (topLevelField as HTMLElement).remove();
      else if (formlyGroup) (formlyGroup as HTMLElement).remove();
      else (citationField as HTMLElement).remove();

      this.safeDisconnect(this.citationObserver);
      this.citationObserver = undefined;
    };

    // Esegui subito (per i casi già presenti nel DOM)
    removeCitationType();

    // Avvia l’osservatore (debounce) per gestire eventuali rigenerazioni
    if (!this.citationObserver) {
      this.citationObserver = new MutationObserver(() => {
        clearTimeout(this.citationTimeout);
        this.citationTimeout = setTimeout(removeCitationType, 50);
      });
      this.citationObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  /** 🔹 Owner: nessuna selezione iniziale (placeholder) + reset coerente */
  private setupOwnerField(field: any, form: FormGroup) {
    const control = field.formControl;
    const key = field.key || 'owner';
    const model = this.hostComponent?.model || {};

    // Validator (se vuoi che sia obbligatorio)
    if (control) {
      control.setValidators(Validators.required);
      control.updateValueAndValidity({ emitEvent: false });
    }

    // 🔸 funzione che porta TUTTO allo stato "placeholder"
    const clearToPlaceholder = () => {
      if (control) {
        control.setValue(null, { emitEvent: true }); // null = placeholder visibile
        control.updateValueAndValidity({ emitEvent: false });
      }
      // Azzeriamo anche eventuali chiavi lette in submit: a null (mai stringhe)
      this.nullifyModelKeys(model, [key, 'owner', 'pickupLocation', 'preferredPickupLocation', 'preferredLocalPickupLocation']);
    };

    // 1) Subito
    clearToPlaceholder();
    // 2) Dopo un micro-tick, per "vincere" eventuali patch iniziali di Formly/Primo
    setTimeout(clearToPlaceholder, 0);

    // 🔸 Reset: torna sempre al placeholder (null)
    const originalReset = form.reset.bind(form);
    form.reset = (...args: any[]) => {
      originalReset(...args);
      clearToPlaceholder();
    };

    // Ordina le biblioteche direttamente nelle opzioni Formly
    this.sortIllLibraries(field);
  }
  //funzione per aggiungere scritta sotto campo owner
  private addOwnerHelpText() {
   const insertText = () => {

    const fieldEl = document.querySelector('formly-field[data-qa="almaResourceSharing.owner"]');
    if (!fieldEl) return;

    const matField = fieldEl.querySelector('mat-form-field');
    if (!matField) return;

    const subscript = matField.querySelector('.mat-mdc-form-field-subscript-wrapper');
    if (!subscript) return;

    let help = subscript.querySelector('.custom-owner-help') as HTMLElement;

    if (!help) {
      help = document.createElement('div');
      help.className = 'custom-owner-help';
      subscript.appendChild(help);
    }

    // ✅ label Alma
    help.innerText = this.translate.instant('ndeResourceSharing.owner.notice');
   };

   insertText();
  }

  /** 🔹 Imposta a null le chiavi del model (stringhe, numeri o oggetti con .value) */
  private nullifyModelKeys(model: any, keys: string[]) {
    keys.forEach(k => {
      if (!k) return;
      if (!(k in model)) return;
      const cur = model[k];
      if (cur && typeof cur === 'object' && 'value' in cur) {
        // pattern oggetto { value: ... } → settiamo value a null
        model[k] = { ...cur, value: null };
      } else {
        // stringhe/numeri/altro → null
        model[k] = null;
      }
    });
  }

  /** Ordina alfabeticamente le biblioteche ILL tramite le opzioni Formly */
  private sortIllLibraries(field: any): void {
    const options = field?.props?.options;

    if (!Array.isArray(options)) {
      console.warn('[ILL] Opzioni biblioteche non disponibili.');
      return;
    }

    field.props.options = [...options].sort(
      (a: any, b: any) =>
        String(a.label ?? '').localeCompare(
          String(b.label ?? ''),
          'it',
          { sensitivity: 'base' }
        )
    );
  }

  /** 🔹 Disconnessione sicura (evita errori se l’observer è undefined/null) */
  private safeDisconnect(obs?: MutationObserver) {
    try { if (obs && typeof obs.disconnect === 'function') obs.disconnect(); } catch { /* no-op */ }
  }
  private filterPurchaseLibraries(field: any): void {
    const options = field?.props?.options;
    const librariesToRemove = new Set([
      '--',
      '112093160006031',
      '112092840006031',
      '112092460006031',
      '112073960006031',
      '112092080006031',
      '3140646770006031',
      '112078600006031',
      '112076220006031',
      '112080160006031',
      '112080540006031',
      '112076600006031',
      '112078180006031',
      '112091760006031',
      '12900830000231',
      '112077340006031',
      '112089820006031',
      '112079740006031',
      '112090200006031',
      '2656375610006031'
    ]);

    if (!Array.isArray(options)) {
      console.warn(
        '[PurchaseRequest] Opzioni biblioteche non disponibili.'
      );
      return;
    }

    field.props.options = options.filter(
      (option: any) =>
        !librariesToRemove.has(String(option.value))
    );
  }

  /** 🔹 Cleanup finale */
  ngOnDestroy() {
    this.safeDisconnect(this.citationObserver);
    clearTimeout(this.citationTimeout);
    this.citationObserver = undefined;
  }
}
