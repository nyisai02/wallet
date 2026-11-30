import { ChangeDetectionStrategy, Component, computed, inject, model, output } from '@angular/core'
import { LucideDynamicIcon } from '@lucide/angular'
import { SavingsProgress } from '../savings/savings-progress'
import { TransactionList } from '../transactions/transaction-list'
import { QuickContacts } from '../transfers/quick-contacts'
import { WalletCard } from '../wallet/wallet-card'
import { cashFlow, money, type Action, type Transaction } from '../wallet/wallet-model'
import { WalletStore } from '../wallet/wallet-store'

@Component({
  selector: 'wallet-dashboard',
  imports: [LucideDynamicIcon, QuickContacts, SavingsProgress, TransactionList, WalletCard],
  template: `
    <div class="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <section class="relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-[#173467] to-[#245dd1] p-5 text-white shadow-xl shadow-blue-950/10 sm:p-6"
               aria-label="Wallet balance">
        <div class="pointer-events-none absolute -top-22 -right-15 -z-10 size-72 rounded-full border-28 border-white/8"></div>
        <div class="pointer-events-none absolute -top-14 -right-24 -z-10 size-72 rounded-full border-24 border-white/8"></div>
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-medium text-blue-100">Available balance</h2>
          <button type="button" class="grid size-9 place-items-center rounded-lg bg-white/10 hover:bg-white/20"
                  [attr.aria-label]="hideBalance() ? 'Show balance' : 'Hide balance'" (click)="hideBalance.set(!hideBalance())">
            <svg [lucideIcon]="hideBalance() ? 'eye-off' : 'eye'" [size]="18" aria-hidden="true" />
          </button>
        </div>
        <p class="mt-2 flex items-baseline gap-2">
          <span class="text-sm font-medium text-blue-100">{{ currency() }}</span>
          <strong class="text-[1.95rem] font-bold tracking-tight tabular-nums sm:text-[2.5rem]">{{ hideBalance() ? '••••••' : money(wallet().balance) }}</strong>
        </p>
        <div class="mt-3 flex items-center justify-between text-xs text-blue-100">
          <span>Main wallet</span><span class="flex items-center gap-2">•••• {{ account().cardSuffix }} <svg lucideIcon="wallet" [size]="15" aria-hidden="true" /></span>
        </div>
        <div class="mt-6 grid gap-1 border-t border-white/18 pt-4" [class]="connected() ? 'grid-cols-3' : 'grid-cols-4'">
          @for (item of quickActions(); track item.action) {
            <button type="button" class="group flex flex-col items-center gap-2 rounded-lg py-1 text-xs font-medium" (click)="actionRequested.emit({ action: item.action })">
              <span class="grid size-10 place-items-center rounded-xl bg-white/16 transition group-hover:bg-white/30">
                <svg [lucideIcon]="item.icon" [size]="18" aria-hidden="true" />
              </span>
              {{ connected() && item.action === 'topUp' ? 'Deposit' : item.title }}
            </button>
          }
        </div>
      </section>

      <section class="panel" aria-labelledby="cash-flow">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="cash-flow" class="section-heading">Cash flow</h2>
          <select #periodControl aria-label="Cash flow period" class="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                  [value]="period()" (change)="period.set(periodControl.value === '30' ? 30 : 7)">
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </div>
        <div class="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs">
          <p class="flex items-center gap-1.5"><span class="size-2 rounded-full bg-blue-600"></span> Money in <b>{{ currency() }} {{ money(flow().incoming) }}</b></p>
          <p class="flex items-center gap-1.5"><span class="size-2 rounded-full bg-blue-200"></span> Money out <b>{{ currency() }} {{ money(flow().outgoing) }}</b></p>
        </div>
        <div class="mt-4 flex h-33 gap-1 border-b border-slate-100" aria-label="Cash flow by day">
          @for (bar of flow().bars; track bar.label) {
            <div class="group flex min-w-0 flex-1 flex-col text-center" [title]="bar.label + ' · In ' + currency() + ' ' + money(bar.incoming) + ' · Out ' + currency() + ' ' + money(bar.outgoing)">
              <div class="flex min-h-0 flex-1 items-end justify-center gap-1 border-b border-slate-100" aria-hidden="true">
                <span class="w-[28%] max-w-4 rounded-t bg-blue-600" [style.height.%]="bar.incomingHeight"></span>
                <span class="w-[28%] max-w-4 rounded-t bg-blue-200" [style.height.%]="bar.outgoingHeight"></span>
              </div>
              <span class="shrink-0 truncate py-2 text-[0.65rem] text-slate-500">{{ bar.label }}</span>
              <span class="sr-only">Money in {{ currency() }} {{ money(bar.incoming) }}. Money out {{ currency() }} {{ money(bar.outgoing) }}.</span>
            </div>
          }
        </div>
      </section>
    </div>

    <div class="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(17rem,1fr)]">
      <section class="panel min-w-0">
        <div class="mb-5 flex items-center justify-between gap-2">
          <h2 class="section-heading">Recent transactions</h2>
          <button type="button" class="text-button whitespace-nowrap text-xs" (click)="screenRequested.emit('Transactions')">
            View all <svg lucideIcon="chevron-right" [size]="15" aria-hidden="true" />
          </button>
        </div>
        <wallet-transaction-list [rows]="recentTransactions()" (transactionSelected)="transactionSelected.emit($event)" />
      </section>
      @if (!connected()) {
        <section class="panel">
        <div class="mb-4 flex items-center justify-between gap-2">
          <h2 class="section-heading">My cards</h2>
          <button type="button" class="text-button text-xs" (click)="screenRequested.emit('Cards')">
            Manage <svg lucideIcon="chevron-right" [size]="15" aria-hidden="true" />
          </button>
        </div>
        <button type="button" class="block w-full rounded-2xl text-left" aria-label="View virtual card" (click)="cardRequested.emit()">
          <wallet-card [frozen]="wallet().frozen" />
        </button>
        </section>
      } @else {
        <section class="panel self-start">
          <h2 class="section-heading mb-4">QR payments</h2>
          <button type="button" class="primary w-full" (click)="qrRequested.emit()">
            <svg lucideIcon="qr-code" [size]="17" aria-hidden="true" /> Scan & pay
          </button>
        </section>
      }
    </div>

    @if (!connected()) {
    <div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <section class="panel">
        <div class="mb-4 flex items-center justify-between gap-2">
          <h2 class="section-heading">Quick transfer</h2>
          <button type="button" class="text-button text-xs" (click)="screenRequested.emit('Transfers')">All transfers</button>
        </div>
        <wallet-quick-contacts (contactSelected)="actionRequested.emit({ action: 'send', recipient: $event })" />
      </section>
      <section class="panel">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="section-heading">QR payments</h2>
          <span class="grid size-9 place-items-center rounded-xl bg-blue-50 text-blue-700"><svg lucideIcon="qr-code" [size]="19" aria-hidden="true" /></span>
        </div>
        <p class="mb-4 text-sm text-slate-500">Scan a demo code or share one to request money.</p>
        <button type="button" class="primary w-full" (click)="qrRequested.emit()">
          <svg lucideIcon="qr-code" [size]="17" aria-hidden="true" /> Scan & pay
        </button>
      </section>
      <section class="panel">
        <div class="mb-4 flex items-center justify-between gap-2">
          <h2 class="section-heading">Savings goal</h2>
          <button type="button" class="text-button text-xs" (click)="screenRequested.emit('Savings goals')">See goal</button>
        </div>
        <wallet-savings-progress [saved]="wallet().savings" />
      </section>
    </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block space-y-5 sm:space-y-6' },
})
export class Dashboard {
  readonly hideBalance = model(false)
  readonly period = model<7 | 30>(7)
  readonly actionRequested = output<{ action: Action; recipient?: string }>()
  readonly screenRequested = output<'Transactions' | 'Cards' | 'Transfers' | 'Savings goals'>()
  readonly transactionSelected = output<Transaction>()
  readonly qrRequested = output<void>()
  readonly cardRequested = output<void>()

  private readonly store = inject(WalletStore)
  protected readonly account = this.store.account
  protected readonly currency = this.store.currency
  protected readonly connected = this.store.session
  protected readonly money = money
  protected readonly wallet = this.store.wallet
  protected readonly recentTransactions = computed(() => this.wallet().transactions.slice(0, 4))
  protected readonly flow = computed(() => cashFlow(this.wallet().transactions, this.period()))
  private readonly allActions = [
    { title: 'Transfer', icon: 'arrow-up-right', action: 'send' },
    { title: 'Top up', icon: 'plus', action: 'topUp' },
    { title: 'Pay bills', icon: 'file-text', action: 'bill' },
    { title: 'Withdraw', icon: 'arrow-down-to-line', action: 'withdraw' },
  ] as const
  protected readonly quickActions = computed(() => this.connected()
    ? this.allActions.filter(item => item.action !== 'bill')
    : this.allActions)

}
