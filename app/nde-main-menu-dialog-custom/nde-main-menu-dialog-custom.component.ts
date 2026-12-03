//add "link utili unimi" in header menu for smartphone:
import { Component, ElementRef, Renderer2 } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { TranslateService } from '@ngx-translate/core';

interface UsefulLink {
  label: string;
  url: string;
}

@Component({
  selector: 'custom-nde-main-menu-dialog-custom',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './nde-main-menu-dialog-custom.component.html',
  styleUrl: './nde-main-menu-dialog-custom.component.scss'
})

export class NdeMainMenuDialogCustomComponent {

  isOpen = false;

  links: UsefulLink[] = [];
  private observer: MutationObserver | null = null;

  constructor(
    private el: ElementRef,
    private renderer: Renderer2,
    private translate: TranslateService
  ) {}

  ngAfterViewInit() {

    this.links = [1, 2, 3, 4].map(i => ({
      label: this.translate.instant(`ndeCustomHeader.link${i}.label`),
      url: this.translate.instant(`ndeCustomHeader.link${i}.url`)
    }));

    if (window.innerWidth < 600) {
      this.tryMoveComponent();
    }
  }


  private tryMoveComponent() {
    const targetClass = '.show-more-main-menu-out-wrapper';
    const target = document.querySelector(targetClass);

    if (target) {
      this.performMove(target);
    } else {
      // Se non c'è, osserviamo il body finché non appare il menu
      this.observer = new MutationObserver((mutations, obs) => {
        const lateTarget = document.querySelector(targetClass);
        if (lateTarget) {
          this.performMove(lateTarget);
          obs.disconnect(); // Smettiamo di osservare una volta fatto
        }
      });

      this.observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  }

  private performMove(target: Element) {
    const dialogActions = target.querySelector('mat-dialog-actions');
    if (dialogActions) {
      this.renderer.insertBefore(target, this.el.nativeElement, dialogActions.nextSibling);
    }
  }

  ngOnDestroy() {
    // Pulizia per evitare memory leak
    if (this.observer) {
      this.observer.disconnect();
    }
  }

  toggleMenu() {
    this.isOpen = !this.isOpen;
  }
}

