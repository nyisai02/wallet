import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, output, signal, viewChild } from '@angular/core'
import { LucideDynamicIcon } from '@lucide/angular'
import { download } from '../shared/download'
import { createQrPayload, readQrPayload, type QrPayment } from './qr-payload'
import { money, parseAmount } from '../wallet/wallet-model'
import { parseDemoAmount } from '../wallet/demo-wallet-api'
import { WalletStore } from '../wallet/wallet-store'

@Component({
  selector: 'wallet-qr-payments',
  imports: [LucideDynamicIcon],
  template: `
    <div class="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" aria-label="QR payment direction">
      <button type="button" class="flex min-h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold"
              [class.bg-white]="mode() === 'pay'" [class.text-blue-700]="mode() === 'pay'"
              [attr.aria-pressed]="mode() === 'pay'" (click)="selectMode('pay')">
        <svg lucideIcon="arrow-up-right" [size]="16" aria-hidden="true" /> QR to pay
      </button>
      <button type="button" class="flex min-h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold"
              [class.bg-white]="mode() === 'receive'" [class.text-blue-700]="mode() === 'receive'"
              [attr.aria-pressed]="mode() === 'receive'" (click)="selectMode('receive')">
        <svg lucideIcon="arrow-down-left" [size]="16" aria-hidden="true" /> QR to receive
      </button>
    </div>

    @if (mode() === 'pay') {
      <div class="relative mx-auto mb-4 grid aspect-square w-full max-w-56 place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50">
        <video #video muted playsinline aria-label="Live camera QR scanner" class="absolute inset-0 size-full object-cover"
               [class.opacity-0]="state() !== 'camera'"></video>
        @if (state() !== 'camera') {
          <svg lucideIcon="qr-code" [size]="82" [strokeWidth]="1" class="text-blue-300" aria-hidden="true" />
        }
        <div class="pointer-events-none absolute inset-5 rounded-xl border-2 border-blue-400"></div>
        <span role="status" class="absolute bottom-3 rounded-full bg-white px-3 py-1 text-xs font-medium text-blue-700">
          @switch (state()) {
            @case ('starting') { Starting camera… }
            @case ('camera') { Align QR inside the frame }
            @case ('image') { Reading image… }
            @default { Ready to scan }
          }
        </span>
      </div>

      <p class="mb-5 text-center text-sm leading-relaxed text-slate-500">
        {{ session() ? 'Scan an external Demo Wallet QR for your connected route and currency.' : 'Scan or choose a MyBank preview QR.' }} You’ll review the payment before confirming.
      </p>
      @if (state() === 'camera' || state() === 'starting') {
        <button type="button" class="primary w-full" (click)="stop()">
          <svg lucideIcon="square" [size]="16" aria-hidden="true" /> Stop scanning
        </button>
      } @else {
        <button type="button" class="primary w-full" [disabled]="state() === 'image'" (click)="startCamera()">
          <svg lucideIcon="camera" [size]="17" aria-hidden="true" /> Start camera scan
        </button>
      }
      <input #qrFile type="file" accept="image/*" hidden aria-label="Choose QR image" (change)="chooseFile(qrFile)">
      <button type="button" class="secondary mt-2 w-full" [disabled]="state() === 'image'" (click)="qrFile.click()">
        <svg lucideIcon="image-plus" [size]="17" aria-hidden="true" /> Choose QR image
      </button>
      @if (!session()) {
        <button type="button" class="text-button mt-3 min-h-9 w-full justify-center" (click)="tryPayment()">
          Try demo QR payment <svg lucideIcon="arrow-right" [size]="16" aria-hidden="true" />
        </button>
      }
    } @else {
      <div class="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-center">
        <p class="font-semibold text-slate-900">{{ account().name }}</p>
        <p class="mb-3 text-xs text-slate-500">{{ session()?.account?.payerDfspId ?? 'MyBank Wallet' }} · {{ currency() }}</p>
        <div class="mx-auto grid size-52 max-w-full place-items-center overflow-hidden rounded-xl bg-white shadow-sm">
          @if (imageUrl(); as url) {
            <img [src]="url" alt="MyBank demo receiving QR code" width="208" height="208">
          } @else {
            <svg lucideIcon="qr-code" [size]="60" class="text-blue-200" aria-hidden="true" />
          }
        </div>
        <button type="button" class="text-button mt-3 min-h-8 text-xs" (click)="copyAccount()"
                [attr.aria-label]="'Copy wallet identifier ' + account().number">
          {{ account().formattedNumber }} <svg lucideIcon="copy" [size]="14" aria-hidden="true" />
        </button>
        @if (parsedAmount(); as requested) {
          <p class="mt-1 text-lg font-semibold text-blue-700">{{ currency() }} {{ money(requested) }}</p>
        }
      </div>

      <label for="qr-amount" class="mb-2 mt-4 block text-sm font-medium">Request an amount <span class="text-slate-500">(optional)</span></label>
      <input #requestAmount id="qr-amount" class="field" [attr.inputmode]="session() ? 'decimal' : 'numeric'" [placeholder]="currency()" [value]="amount()"
             [attr.aria-invalid]="!validAmount()" [attr.aria-describedby]="validAmount() ? null : 'qr-amount-error'"
             (input)="setAmount(requestAmount.value)">
      @if (!validAmount()) {
        <p id="qr-amount-error" role="alert" class="mt-2 text-sm text-red-700">{{ session() ? 'Enter a positive amount with up to four decimal places.' : 'Enter a positive whole MMK amount.' }}</p>
      }
      <button type="button" class="primary mt-4 w-full" [disabled]="!svg() || !validAmount()" (click)="saveQr()">
        <svg lucideIcon="download" [size]="16" aria-hidden="true" /> Save QR code
      </button>
    }

    @if (error()) {
      <p role="alert" class="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error() }}</p>
    }
    @if (status()) {
      <p role="status" class="mt-3 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{{ status() }}</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QrPayments {
  readonly pay = output<QrPayment>()

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video')
  private stream?: MediaStream
  private timer?: ReturnType<typeof setInterval>
  private scanId = 0

  private readonly store = inject(WalletStore)
  protected readonly account = this.store.account
  protected readonly session = this.store.session
  protected readonly currency = this.store.currency
  protected readonly money = money
  protected readonly mode = signal<'pay' | 'receive'>('pay')
  protected readonly amount = signal('')
  protected readonly parsedAmount = computed(() => this.session() ? parseDemoAmount(this.amount()) : parseAmount(this.amount()))
  protected readonly validAmount = computed(() => this.amount().trim() === '' || this.parsedAmount() !== null)
  protected readonly state = signal<'idle' | 'starting' | 'camera' | 'image'>('idle')
  protected readonly error = signal('')
  protected readonly status = signal('')
  protected readonly svg = signal('')
  protected readonly imageUrl = computed(() =>
    this.svg() ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(this.svg()) : '',
  )

  constructor() {
    effect((onCleanup) => {
      if (this.mode() !== 'receive') return
      const amount = this.amount()
      this.svg.set('')
      if (amount.trim() && !this.validAmount()) return
      const payload = createQrPayload(this.parsedAmount(), this.session())
      let current = true
      onCleanup(() => { current = false })

      void import('qrcode').then(({ default: qr }) =>
        qr.toString(payload, { type: 'svg', width: 224, margin: 4, color: { dark: '#172e63', light: '#ffffff' } }),
      ).then((svg) => {
        if (current) this.svg.set(svg)
      }).catch(() => {
        if (current) this.error.set('The QR code could not be generated.')
      })
    })
  }

  protected selectMode(mode: 'pay' | 'receive'): void {
    if (this.mode() === mode) return
    this.stop()
    this.error.set('')
    this.status.set('')
    this.mode.set(mode)
  }

  protected setAmount(value: string): void {
    if (value === this.amount()) return
    this.svg.set('')
    this.error.set('')
    this.status.set('')
    this.amount.set(value)
  }

  protected saveQr(): void {
    if (!this.svg() || !this.validAmount()) return
    download(this.svg(), 'image/svg+xml;charset=utf-8', 'wallet-demo-receive-qr.svg')
    this.status.set('QR code downloaded.')
  }

  protected async copyAccount(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.account().number)
      this.status.set('Wallet identifier copied.')
    } catch {
      this.status.set(this.account().number)
    }
  }

  protected tryPayment(): void {
    this.stop()
    this.pay.emit({ recipient: 'MyBank demo merchant', amount: '' })
  }

  protected stop(): void {
    this.scanId++
    clearInterval(this.timer)
    this.timer = undefined
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = undefined
    const player = this.video()?.nativeElement
    if (player) player.srcObject = null
    this.state.set('idle')
  }

  protected async startCamera(): Promise<void> {
    this.stop()
    this.error.set('')
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set('Camera scanning requires an HTTPS or localhost connection. You can still choose a QR image.')
      return
    }

    const scan = this.scanId
    this.state.set('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      if (scan !== this.scanId) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      this.stream = stream
      const player = this.video()?.nativeElement
      if (!player) throw new Error('Camera preview is unavailable.')
      player.srcObject = stream
      const [{ default: decode }] = await Promise.all([import('jsqr'), player.play()])
      if (scan !== this.scanId) return

      const surface = this.createScanSurface()
      this.state.set('camera')
      this.timer = setInterval(() => {
        if (scan !== this.scanId || player.readyState < 2 || !player.videoWidth || !player.videoHeight) return
        try {
          const pixels = this.capture(surface, player, player.videoWidth, player.videoHeight, 800)
          const code = decode(pixels.data, pixels.width, pixels.height)
          if (code) this.accept(code.data)
        } catch {
          this.stop()
          this.error.set('The camera frame could not be read. Try again or choose a QR image.')
        }
      }, 250)
    } catch (cause) {
      if (scan !== this.scanId) return
      this.stop()
      const name = cause instanceof Error ? cause.name : ''
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        this.error.set('Camera access was blocked. Allow it in your browser settings or choose a QR image.')
      } else if (name === 'NotFoundError') {
        this.error.set('No camera was found. You can still choose a QR image.')
      } else {
        this.error.set('The camera could not start. Choose a QR image or try the camera again.')
      }
    }
  }

  protected async chooseFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    this.stop()
    this.error.set('')
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      this.error.set('Choose a QR image 10 MB or smaller.')
      return
    }

    const scan = this.scanId
    const url = URL.createObjectURL(file)
    this.state.set('image')
    try {
      const image = new Image()
      image.src = url
      const [{ default: decode }] = await Promise.all([import('jsqr'), image.decode()])
      if (scan !== this.scanId) return
      if (!image.naturalWidth || !image.naturalHeight) throw new Error('This image is empty.')

      const pixels = this.capture(this.createScanSurface(), image, image.naturalWidth, image.naturalHeight, 2048)
      const code = decode(pixels.data, pixels.width, pixels.height)
      if (code) this.accept(code.data)
      else this.error.set('No QR code found. Choose a clear, uncropped image and try again.')
    } catch {
      if (scan === this.scanId) this.error.set('This QR image could not be read.')
    } finally {
      URL.revokeObjectURL(url)
      if (scan === this.scanId) this.state.set('idle')
    }
  }

  private accept(value: string): void {
    this.stop()
    const payment = readQrPayload(value)
    const session = this.session()
    if (session && (!payment?.provider || payment.currency !== session.currency || payment.hub !== session.hub)) {
      this.error.set('Choose an external Demo Wallet QR for ' + session.hub + ' and ' + session.currency + '.')
    } else if (payment && (session || !payment.provider)) {
      this.pay.emit(payment)
    } else {
      this.error.set('This QR code is unsupported. Choose a MyBank preview QR.')
    }
  }

  private createScanSurface() {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Image scanning is unavailable in this browser.')
    return { canvas, context }
  }

  private capture(
    { canvas, context }: { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D },
    source: CanvasImageSource,
    width: number,
    height: number,
    limit: number,
  ): ImageData {
    const scale = Math.min(1, limit / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    return context.getImageData(0, 0, canvas.width, canvas.height)
  }

  ngOnDestroy(): void {
    this.stop()
  }
}
