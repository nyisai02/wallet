import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core'
import { LucideDynamicIcon } from '@lucide/angular'
import { demoHubs } from './demo-wallet-api'
import { WalletStore } from './wallet-store'

@Component({
  selector: 'wallet-connection',
  imports: [LucideDynamicIcon],
  template: `
    <main id="main" class="grid min-h-screen place-items-center p-5">
      <section class="panel w-full max-w-md">
        <div class="mb-5 flex items-center gap-3">
          <span class="grid size-10 place-items-center rounded-xl bg-blue-600 text-white"><svg lucideIcon="landmark" [size]="22" aria-hidden="true" /></span>
          <span class="text-2xl font-bold tracking-tight text-[#173467]">MyBank<span class="text-blue-600">.</span></span>
        </div>
        <h1 class="text-xl font-bold text-[#132c56]">Connect to Demo Wallet</h1>
        <p class="mt-2 mb-5 text-sm text-slate-600">Use a registered mobile number and the currency configured for that wallet.</p>
        <form class="space-y-4" (submit)="connect($event, mobile.value, walletCurrency.value, hub.value)">
          <label class="block text-sm font-medium">
            Mobile number (MSISDN)
            <input #mobile class="field mt-1.5" type="tel" autocomplete="tel" maxlength="16" [disabled]="connecting()" required>
          </label>
          <label class="block text-sm font-medium">
            Wallet currency
            <input #walletCurrency class="field mt-1.5 uppercase" value="MMK" maxlength="3" [disabled]="connecting()" required>
          </label>
          <label class="block text-sm font-medium">
            Transfer route
            <select #hub class="field mt-1.5" [disabled]="connecting()">
              @for (route of demoHubs; track route.id) { <option [value]="route.id">{{ route.name }}</option> }
            </select>
          </label>
          @if (error()) { <p role="alert" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error() }}</p> }
          <button type="submit" class="primary w-full" [disabled]="connecting()">{{ connecting() ? 'Connecting…' : 'Connect wallet' }}</button>
        </form>
        <button type="button" class="text-button mt-4 w-full justify-center" [disabled]="connecting()" (click)="openPreview()">Open standalone preview</button>
      </section>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletConnection {
  readonly previewOpened = output<void>()

  private readonly store = inject(WalletStore)
  protected readonly demoHubs = demoHubs
  protected readonly connecting = signal(false)
  protected readonly error = signal('')

  protected async connect(event: Event, mobileInput: string, currencyInput: string, hub: string): Promise<void> {
    event.preventDefault()
    if (this.connecting()) return
    const mobile = mobileInput.trim()
    const currency = currencyInput.trim().toUpperCase()
    const route = demoHubs.find(item => item.id === hub)
    if (!/^\+?\d{5,15}$/.test(mobile) || !/^[A-Z]{3}$/.test(currency) || !route) {
      this.error.set('Enter your Demo Wallet mobile number and a three-letter currency code.')
      return
    }
    this.error.set('')
    this.connecting.set(true)
    try {
      await this.store.connect(mobile, currency, route.id)
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not connect to Demo Wallet.')
    } finally {
      this.connecting.set(false)
    }
  }

  protected openPreview(): void {
    this.error.set('')
    this.store.openPreview()
    this.previewOpened.emit()
  }
}
