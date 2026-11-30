import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { LucideDynamicIcon } from '@lucide/angular'
import { money, savingsName, savingsTarget } from '../wallet/wallet-model'

@Component({
  selector: 'wallet-savings-progress',
  imports: [LucideDynamicIcon],
  template: `
    <div class="flex items-center gap-3">
      <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><svg lucideIcon="laptop" [size]="19" aria-hidden="true" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold">{{ savingsName }}</p>
        <p class="text-xs text-slate-500">MMK {{ money(saved()) }} of {{ money(savingsTarget) }}</p>
      </div>
      <span class="text-xs font-semibold text-blue-700">{{ goalProgress() }}%</span>
    </div>
    <progress class="mt-4 block h-2 w-full overflow-hidden rounded-full bg-slate-100 [&::-moz-progress-bar]:bg-blue-600 [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-slate-100 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-blue-600"
              [value]="goalProgress()" max="100" [attr.aria-label]="savingsName + ' savings progress'"></progress>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SavingsProgress {
  readonly saved = input.required<number>()

  protected readonly money = money
  protected readonly savingsName = savingsName
  protected readonly savingsTarget = savingsTarget
  protected readonly goalProgress = computed(() => Math.min(100, Math.round(this.saved() / savingsTarget * 100)))
}
