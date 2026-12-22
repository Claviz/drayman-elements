import { Injector, NgModule } from '@angular/core';
import { createCustomElement } from '@angular/elements';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { NgxChartsModule } from '@swimlane/ngx-charts';

import { NgxChartsComponent } from './ngx-charts/ngx-charts.component';

@NgModule({
    imports: [
        BrowserModule,
        BrowserAnimationsModule,
        NgxChartsModule,
    ],
    declarations: [NgxChartsComponent]
})
export class AppModule {
  constructor(private injector: Injector) {
  }

  ngDoBootstrap() {
    const el = createCustomElement(NgxChartsComponent, { injector: this.injector, });
    customElements.define('drayman-ngx-charts', el);
  }
}