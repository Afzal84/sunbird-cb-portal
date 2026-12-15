import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog'
import { EventService, WsEvents } from '@sunbird-cb/utils-v2'
import { environment } from 'src/environments/environment'

import { CertificateDialogComponent } from './certificate-dialog.component'

const mockAddImage = jest.fn()
const mockSave = jest.fn()
jest.mock('jspdf', () => ({
  jsPDF: jest.fn().mockImplementation(() => ({
    addImage: mockAddImage,
    save: mockSave,
  })),
}))

describe('CertificateDialogComponent', () => {
  let component: CertificateDialogComponent
  let fixture: ComponentFixture<CertificateDialogComponent>
  const mockEventService = { raiseInteractTelemetry: jest.fn() }
  const mockDialogRef = { close: jest.fn() }
  const dialogData = { cet: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', certId: 'cert-123' }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [CertificateDialogComponent],
      providers: [
        { provide: EventService, useValue: mockEventService },
        { provide: MatDialogRef, useValue: mockDialogRef },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
      ],
      schemas: [NO_ERRORS_SCHEMA],
      teardown: { destroyAfterEach: true, rethrowErrors: false },
    })
    // the template uses pipes/directives from other modules; only the class logic is tested here
    .overrideTemplate(CertificateDialogComponent, '')
    .compileComponents()
  }))

  beforeEach(() => {
    jest.clearAllMocks()
    fixture = TestBed.createComponent(CertificateDialogComponent)
    component = fixture.componentInstance
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  describe('ngOnInit', () => {
    it('should set the certificate url and the LinkedIn share url', () => {
      component.ngOnInit()

      expect(component.url).toBe(dialogData.cet)
      expect(component.navUrl).toBe(
        // tslint:disable-next-line:max-line-length
        `https://www.linkedin.com/sharing/share-offsite/?url=${environment.contentHost}/apis/public/v8/cert/download/${dialogData.certId}`
      )
    })
  })

  describe('raiseIntreactTelemetry', () => {
    it('should raise download telemetry with the given action', () => {
      component.raiseIntreactTelemetry('pdf')

      expect(mockEventService.raiseInteractTelemetry).toHaveBeenCalledWith(
        { type: WsEvents.EnumInteractTypes.CLICK, id: 'download-certificate', subType: 'pdf' },
        { id: dialogData.certId, type: WsEvents.EnumInteractSubTypes.CERTIFICATE }
      )
    })

    it('should use an empty subType when no action is given', () => {
      component.raiseIntreactTelemetry()

      expect(mockEventService.raiseInteractTelemetry).toHaveBeenCalledWith(
        expect.objectContaining({ subType: '' }),
        expect.anything()
      )
    })
  })

  describe('raiseShareIntreactTelemetry', () => {
    it('should raise share telemetry with type and action', () => {
      component.raiseShareIntreactTelemetry('share', 'linkedin')

      expect(mockEventService.raiseInteractTelemetry).toHaveBeenCalledWith(
        {
          type: WsEvents.EnumInteractTypes.CLICK,
          id: `share-${WsEvents.EnumInteractSubTypes.CERTIFICATE}`,
          subType: 'linkedin',
        },
        { id: dialogData.certId, type: WsEvents.EnumInteractSubTypes.CERTIFICATE }
      )
    })

    it('should use an empty subType when no action is given', () => {
      component.raiseShareIntreactTelemetry('share')

      expect(mockEventService.raiseInteractTelemetry).toHaveBeenCalledWith(
        expect.objectContaining({ subType: '' }),
        expect.anything()
      )
    })
  })

  describe('shareCert', () => {
    it('should raise share telemetry and open the LinkedIn url in a new tab', () => {
      const openSpy = jest.spyOn(window, 'open').mockReturnValue(null)
      component.ngOnInit()

      component.shareCert()

      expect(mockEventService.raiseInteractTelemetry).toHaveBeenCalledWith(
        expect.objectContaining({ subType: '' }),
        expect.anything()
      )
      expect(openSpy).toHaveBeenCalledWith(component.navUrl, '_blank')
    })
  })

  describe('downloadCert', () => {
    it('should raise telemetry and trigger an svg download through a hidden link', () => {
      const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
      const appendSpy = jest.spyOn(document.body, 'appendChild')

      component.downloadCert()

      expect(mockEventService.raiseInteractTelemetry).toHaveBeenCalledWith(
        expect.objectContaining({ subType: 'svg' }),
        expect.anything()
      )
      const anchor = appendSpy.mock.calls[0][0] as HTMLAnchorElement
      expect(anchor.href).toBe(dialogData.cet)
      expect(anchor.download).toBe('Certificate')
      expect(clickSpy).toHaveBeenCalled()
      expect(document.body.contains(anchor)).toBe(false)
    })
  })

  describe('image based downloads', () => {
    let createdImage: any
    let mockCtx: any

    beforeEach(() => {
      createdImage = undefined
      const RealImage = window.Image
      jest.spyOn(window, 'Image').mockImplementation(() => {
        createdImage = new RealImage()
        return createdImage
      })
      mockCtx = { drawImage: jest.fn() }
      jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,abc')
    })

    describe('downloadCertPng', () => {
      it('should draw the certificate on a canvas and download it as png', () => {
        jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx)
        const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)

        component.downloadCertPng()
        expect(mockEventService.raiseInteractTelemetry).toHaveBeenCalledWith(
          expect.objectContaining({ subType: 'png' }),
          expect.anything()
        )
        expect(createdImage.src).toBe(dialogData.cet)
        expect(createdImage.width).toBe(1820)
        expect(createdImage.height).toBe(1000)

        createdImage.onload()

        expect(mockCtx.drawImage).toHaveBeenCalledWith(createdImage, 0, 0, 1820, 1000)
        expect(HTMLCanvasElement.prototype.toDataURL).toHaveBeenCalledWith('image/png', 1.0)
        expect(clickSpy).toHaveBeenCalled()
      })

      it('should not download when the canvas context is unavailable', () => {
        jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
        const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)

        component.downloadCertPng()
        createdImage.onload()

        expect(clickSpy).not.toHaveBeenCalled()
      })
    })

    describe('downloadCertPdf', () => {
      it('should draw the certificate on a canvas and save it as pdf', async () => {
        jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx)

        await component.downloadCertPdf()
        expect(mockEventService.raiseInteractTelemetry).toHaveBeenCalledWith(
          expect.objectContaining({ subType: 'pdf' }),
          expect.anything()
        )

        createdImage.onload()

        expect(mockCtx.drawImage).toHaveBeenCalledWith(createdImage, 0, 0, 1820, 1000)
        expect(mockAddImage).toHaveBeenCalledWith('data:image/png;base64,abc', 10, 20, 600, 350)
        expect(mockSave).toHaveBeenCalledWith('Certificate.pdf')
      })

      it('should not save a pdf when the canvas context is unavailable', async () => {
        jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

        await component.downloadCertPdf()
        createdImage.onload()

        expect(mockSave).not.toHaveBeenCalled()
      })
    })
  })
})
