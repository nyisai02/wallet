import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core'
import { LucideDynamicIcon } from '@lucide/angular'
import { download } from '../shared/download'
import { createReceiptImage } from '../transactions/receipt-image'
import type { PartyIdType } from '../wallet/demo-wallet-api'
import { actions, money, transactionDate, transactionReference, type Action, type Transaction } from '../wallet/wallet-model'
import { WalletStore, type PaymentReceipt, type WalletDraft } from '../wallet/wallet-store'

type PaymentMode = 'action' | 'receipt'

@Component({
  selector: 'wallet-payment-dialog',
  imports: [LucideDynamicIcon, NgTemplateOutlet],
  template: `
    <dialog #dialog aria-labelledby="payment-dialog-title"
            class="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/42 backdrop:backdrop-blur-xs"
            (close)="clearClosedModal()" (cancel)="cancelModal($event)" (click)="closeOnBackdrop($event)">
      <div class="p-5 sm:p-6">
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 id="payment-dialog-title" class="text-xl font-bold tracking-tight">{{ title() }}</h2>
          <button type="button" class="icon-button" aria-label="Close dialog" [disabled]="busy()" (click)="closeModal()"><svg lucideIcon="x" [size]="20" aria-hidden="true" /></button>
        </div>

        @switch (mode()) {
          @case ('action') {
            @if (receipt(); as completed) {
              <div class="text-center">
                @if (completed.status === undefined || completed.status === 'Completed') {
                  <div class="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-700"><svg lucideIcon="check-check" [size]="25" aria-hidden="true" /></div>
                }
                <p class="text-lg font-semibold">{{ completed.category }} · {{ completed.status ?? 'Completed' }}</p>
                <p class="my-2 text-2xl font-bold">{{ currency() }} {{ money(completed.amount) }}</p>
                <p class="text-sm text-slate-600">{{ completed.name }}</p>
                @if (transactionReference(completed); as reference) { <p class="mt-2 break-all text-xs text-slate-500">{{ reference }}</p> }
                <ng-container [ngTemplateOutlet]="receiptActions" [ngTemplateOutletContext]="{ $implicit: completed }" />
                <button type="button" class="text-button mt-3 min-h-9" [disabled]="busy()" (click)="openHistory()">View transaction history</button>
              </div>
            } @else if (draft(); as review) {
              <p class="mb-4 text-sm text-slate-600">Review the details before you confirm.</p>
              <dl class="space-y-3 rounded-xl bg-slate-50 p-4 text-sm">
                <div class="flex justify-between gap-4">
                  <dt>{{ reviewTargetLabel(review) }}</dt>
                  <dd class="break-all text-right font-semibold">{{ review.target }}</dd>
                </div>
                @if (review.provider) {
                  <div class="flex justify-between gap-4"><dt>Recipient provider</dt><dd class="font-semibold">{{ review.provider }}</dd></div>
                }
                <div class="flex justify-between gap-4"><dt>{{ review.transferId ? 'Quoted debit' : 'Amount' }}</dt><dd class="font-semibold">{{ currency() }} {{ money(review.amount) }}</dd></div>
                @if (review.receiveAmount; as receive) {
                  <div class="flex justify-between gap-4"><dt>Recipient receives</dt><dd class="font-semibold">{{ receive.currency }} {{ money(receive.amount) }}</dd></div>
                }
                @if (preview()) { <div class="flex justify-between gap-4"><dt>Fee</dt><dd class="font-medium text-emerald-700">Free</dd></div> }
              </dl>
              <button type="button" class="primary mt-5 w-full" [disabled]="busy()" (click)="confirm()">
                <svg lucideIcon="check" [size]="17" aria-hidden="true" /> {{ busy() ? 'Confirming…' : confirmLabel(review.action) }}
              </button>
              <button type="button" class="text-button mt-3 min-h-9 w-full justify-center" [disabled]="busy()" (click)="draft.set(null)">Back to edit</button>
            } @else {
              <form class="space-y-4" (submit)="review($event)" novalidate>
                <p class="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">Available balance <b>{{ currency() }} {{ money(wallet().balance) }}</b></p>
                @if (session(); as connected) {
                  @if (action() === 'send') {
                    <label class="block text-sm font-medium">
                      Recipient provider
                      <select #providerInput class="field mt-1.5" required [disabled]="busy() || loadingProviders()" (change)="provider.set(providerInput.value)">
                        <option value="" [selected]="!providers().includes(provider())">{{ loadingProviders() ? 'Loading providers…' : 'Select a provider' }}</option>
                        @for (option of providers(); track option) { <option [value]="option" [selected]="option === provider()">{{ option }}</option> }
                      </select>
                    </label>
                    @if (providersError()) {
                      <p role="alert" class="text-sm text-red-700">{{ providersError() }}</p>
                      <button type="button" class="text-button" (click)="loadProviders()">Retry loading providers</button>
                    }
                    @if (connected.hub !== 'thitsaconnect') {
                      <label class="block text-sm font-medium">
                        Recipient ID type
                        <select #idType class="field mt-1.5" [value]="partyIdType()" [disabled]="busy()" (change)="partyIdType.set(idType.value === 'ACCOUNT_ID' ? 'ACCOUNT_ID' : 'MSISDN')">
                          <option value="MSISDN">Mobile number (MSISDN)</option>
                          <option value="ACCOUNT_ID">Account ID</option>
                        </select>
                      </label>
                    }
                    <label class="block text-sm font-medium">
                      {{ partyIdType() === 'MSISDN' ? 'Recipient mobile number' : 'Recipient account ID' }}
                      <input #idInput class="field mt-1.5" [attr.inputmode]="partyIdType() === 'MSISDN' ? 'tel' : null" autocomplete="off"
                             maxlength="128" required [disabled]="busy()" [value]="recipient()" (input)="recipient.set(idInput.value)">
                    </label>
                    @if (partyIdType() === 'ACCOUNT_ID') {
                      <label class="block text-sm font-medium">
                        Recipient mobile number (optional)
                        <input #subInput class="field mt-1.5" type="tel" maxlength="16" [disabled]="busy()" [value]="subId()" (input)="subId.set(subInput.value)">
                      </label>
                    }
                  }
                } @else if (actions[action()].label) {
                  <label class="block text-sm font-medium">
                    {{ actions[action()].label }}
                    <input #recipientInput class="field mt-1.5" autocomplete="off" maxlength="120" required [disabled]="busy()"
                           [value]="recipient()" (input)="recipient.set(recipientInput.value)">
                  </label>
                }
                <label class="block text-sm font-medium">
                  Amount ({{ currency() }})
                  <input #amountInput class="field mt-1.5" [attr.inputmode]="session() ? 'decimal' : 'numeric'" placeholder="0" required [disabled]="busy()"
                         [value]="amount()" (input)="amount.set(amountInput.value)">
                </label>
                @if (error()) { <p role="alert" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error() }}</p> }
                <button type="submit" class="primary w-full" [disabled]="busy() || (session() && action() === 'send' && !providers().length)">
                  {{ busy() ? 'Getting quote…' : session() && action() === 'send' ? 'Get quote' : 'Review details' }}
                  <svg lucideIcon="arrow-right" [size]="17" aria-hidden="true" />
                </button>
              </form>
            }
          }
          @case ('receipt') {
            @if (receipt(); as transaction) {
              <dl class="divide-y divide-slate-100 rounded-xl border border-slate-100 px-4 text-sm">
                <div class="flex justify-between gap-3 py-3"><dt>Transaction</dt><dd class="break-all text-right font-semibold">{{ transaction.name }}</dd></div>
                <div class="flex justify-between gap-3 py-3"><dt>Category</dt><dd>{{ transaction.category }}</dd></div>
                <div class="flex justify-between gap-3 py-3"><dt>Amount</dt><dd class="font-semibold">{{ transaction.amount > 0 ? '+' : '−' }} {{ currency() }} {{ money(transaction.amount) }}</dd></div>
                <div class="flex justify-between gap-3 py-3"><dt>Date</dt><dd>{{ transactionDate(transaction.date) }}</dd></div>
                @if (transactionReference(transaction); as reference) {
                  <div class="flex justify-between gap-3 py-3"><dt>Reference</dt><dd class="break-all text-right">{{ reference }}</dd></div>
                }
                <div class="flex justify-between gap-3 py-3"><dt>Status</dt><dd>{{ transaction.status ?? 'Completed' }}</dd></div>
              </dl>
              <ng-container [ngTemplateOutlet]="receiptActions" [ngTemplateOutletContext]="{ $implicit: transaction }" />
            }
          }
        }
      </div>
    </dialog>

    <ng-template #receiptActions let-transaction>
      @if (transaction.detail) { <p role="status" class="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{{ transaction.detail }}</p> }
      @if (refreshError()) { <p role="alert" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ refreshError() }}</p> }
      @if (transaction.status === 'Pending' && transaction.transferId) {
        <button type="button" class="primary mt-5 w-full" [disabled]="busy()" (click)="refreshTransferStatus()">{{ busy() ? 'Checking…' : 'Check transfer status' }}</button>
      } @else if (transaction.status === undefined || transaction.status === 'Completed') {
        @if (receiptDownloadError()) {
          <p role="alert" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ receiptDownloadError() }}</p>
        }
        <button type="button" class="primary mt-5 w-full" [disabled]="busy() || downloadingReceipt()" (click)="saveReceipt(transaction)">
          <svg lucideIcon="download" [size]="16" aria-hidden="true" /> {{ downloadingReceipt() ? 'Preparing receipt…' : 'Download receipt' }}
        </button>
      }
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentDialog {
  readonly historyRequested = output<void>()
  readonly paymentCompleted = output<Transaction>()

  private readonly store = inject(WalletStore)
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog')
  protected readonly session = this.store.session
  protected readonly preview = this.store.preview
  protected readonly wallet = this.store.wallet
  protected readonly currency = this.store.currency
  protected readonly refreshError = this.store.refreshError
  protected readonly actions = actions
  protected readonly money = money
  protected readonly transactionDate = transactionDate
  protected readonly transactionReference = transactionReference

  protected readonly mode = signal<PaymentMode | null>(null)
  protected readonly action = signal<Action>('send')
  protected readonly recipient = signal('')
  protected readonly provider = signal('')
  protected readonly partyIdType = signal<PartyIdType>('MSISDN')
  protected readonly subId = signal('')
  protected readonly providers = signal<string[]>([])
  protected readonly amount = signal('')
  protected readonly error = signal('')
  protected readonly busy = signal(false)
  protected readonly loadingProviders = signal(false)
  protected readonly providersError = signal('')
  protected readonly draft = signal<WalletDraft | null>(null)
  protected readonly receipt = signal<PaymentReceipt | null>(null)
  protected readonly downloadingReceipt = signal(false)
  protected readonly receiptDownloadError = signal('')

  protected readonly title = computed(() => {
    if (this.mode() === 'receipt') return 'Transaction details'
    if (this.receipt()) return 'Payment result'
    if (this.session() && this.action() === 'topUp') return 'Deposit funds'
    return actions[this.action()].title
  })

  openAction(action: Action, target = '', amount = '', provider = ''): void {
    if (this.busy()) return
    this.action.set(action)
    this.recipient.set(target)
    this.amount.set(amount)
    this.provider.set(provider)
    this.partyIdType.set('MSISDN')
    this.subId.set('')
    this.open('action')
    if (this.session() && action === 'send' && !this.providers().length) void this.loadProviders()
  }

  openReceipt(transaction: PaymentReceipt): void {
    this.open('receipt', transaction)
  }

  protected reviewTargetLabel(draft: WalletDraft): string {
    if (draft.transferId) return 'Recipient'
    if (this.session()) return 'Wallet'
    return draft.action === 'topUp' ? 'From' : 'To'
  }

  protected confirmLabel(action: Action): string {
    switch (action) {
      case 'topUp': return this.session() ? 'Confirm deposit' : 'Confirm top-up'
      case 'withdraw': return 'Confirm withdrawal'
      case 'savings': return 'Confirm contribution'
      default: return 'Confirm transfer'
    }
  }

  protected async loadProviders(): Promise<void> {
    const session = this.session()
    if (!session || this.loadingProviders()) return
    this.loadingProviders.set(true)
    this.providersError.set('')
    try {
      const providers = await this.store.providers()
      if (!providers.length) throw new Error('This Demo Wallet server has no recipient providers configured.')
      if (this.session() === session) this.providers.set(providers)
    } catch (error) {
      if (this.session() === session) this.providersError.set(this.message(error))
    } finally {
      if (this.session() === session) this.loadingProviders.set(false)
    }
  }

  private open(mode: PaymentMode, transaction: PaymentReceipt | null = null): void {
    if (this.busy()) return
    this.draft.set(null)
    this.receipt.set(transaction)
    this.receiptDownloadError.set('')
    this.error.set('')
    this.mode.set(mode)
    const dialog = this.dialog().nativeElement
    if (!dialog.open) dialog.showModal()
  }

  protected closeModal(): void {
    if (this.busy()) return
    this.mode.set(null)
    this.dialog().nativeElement.close()
  }

  protected clearClosedModal(): void {
    if (!this.dialog().nativeElement.open) this.mode.set(null)
  }

  protected closeOnBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.closeModal()
  }

  protected cancelModal(event: Event): void {
    if (this.busy()) event.preventDefault()
  }

  protected async review(event: Event): Promise<void> {
    event.preventDefault()
    if (this.busy()) return
    this.error.set('')
    this.busy.set(true)
    try {
      const identifier = this.recipient().trim()
      const provider = this.provider()
      const idType = this.partyIdType()
      const subId = this.subId().trim()
      if (this.session() && this.action() === 'send') {
        if (!this.providers().includes(provider)) throw new Error('Select a recipient provider.')
        if (idType === 'MSISDN' && !/^\+?\d{5,15}$/.test(identifier)) {
          throw new Error('Enter a valid recipient mobile number.')
        }
        if (idType === 'ACCOUNT_ID' && (!identifier || identifier.length > 128)) {
          throw new Error('Enter a valid recipient account ID.')
        }
        if (idType === 'ACCOUNT_ID' && subId && !/^\+?\d{5,15}$/.test(subId)) {
          throw new Error('Enter a valid optional recipient mobile number.')
        }
      }
      this.draft.set(await this.store.review(this.action(), this.amount(), identifier, { identifier, provider, idType, subId }))
    } catch (error) {
      this.error.set(this.message(error))
    } finally {
      this.busy.set(false)
    }
  }

  protected async confirm(): Promise<void> {
    const draft = this.draft()
    if (!draft || this.receipt() || this.busy()) return
    this.busy.set(true)
    this.error.set('')
    try {
      const receipt = await this.store.post(draft)
      this.receipt.set(receipt)
      if ((receipt.status ?? 'Completed') === 'Completed') this.paymentCompleted.emit(receipt)
      await this.store.refresh()
    } catch (error) {
      this.error.set(this.message(error))
      this.draft.set(null)
    } finally {
      this.busy.set(false)
    }
  }

  protected async refreshTransferStatus(): Promise<void> {
    const receipt = this.receipt()
    if (!receipt?.transferId || this.busy()) return
    this.busy.set(true)
    try {
      this.receipt.set(await this.store.checkStatus(receipt))
      await this.store.refresh()
    } finally {
      this.busy.set(false)
    }
  }

  protected openHistory(): void {
    this.closeModal()
    this.historyRequested.emit()
  }

  protected async saveReceipt(transaction: Transaction): Promise<void> {
    if (this.downloadingReceipt()) return
    this.downloadingReceipt.set(true)
    this.receiptDownloadError.set('')
    try {
      const source = this.preview() ? 'Standalone preview' : 'Demo Wallet sandbox'
      const image = await createReceiptImage(transaction, source)
      const reference = transactionReference(transaction)?.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 80)
      const filename = reference ? 'mybank-receipt-' + reference + '.png' : 'mybank-receipt.png'
      download(image, 'image/png', filename)
    } catch {
      if (this.receipt() === transaction) {
        this.receiptDownloadError.set('The receipt image could not be created. Please try again.')
      }
    } finally {
      this.downloadingReceipt.set(false)
    }
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'Could not complete the request.'
  }
}
