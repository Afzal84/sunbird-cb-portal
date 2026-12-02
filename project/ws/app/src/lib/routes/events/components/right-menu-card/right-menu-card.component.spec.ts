import { inject } from '@angular/core'
import { RightMenuCardComponent } from './right-menu-card.component'

jest.mock('@angular/core', () => ({
  ...jest.requireActual('@angular/core'),
  inject: jest.fn(),
}))

jest.mock('@sunbird-cb/utils-v2', () => ({
  ConfigurationsService: class ConfigurationsService {},
  EventService: class EventService {},
  SearchJourneyService: class SearchJourneyService {},
  WsEvents: {
    EnumInteractTypes: { CLICK: 'CLICK' },
    EnumTelemetrymodules: { EVENTS: 'EVENTS' },
  },
}))

jest.mock('../../services/events.service', () => ({
  EventService: class EventService {},
}))

jest.mock('../../../../routes/dialog-confirm/dialog-confirm.component', () => ({
  DialogConfirmComponent: class DialogConfirmComponent {},
}))

describe('RightMenuCardComponent certificate requirement', () => {
  let component: RightMenuCardComponent

  beforeEach(() => {
    ;(inject as unknown as jest.Mock).mockReturnValue({
      getCdataForContent: jest.fn().mockReturnValue(null),
    })
    component = new RightMenuCardComponent(
      { open: jest.fn() } as any,
      {} as any,
      { userProfile: undefined } as any,
      {} as any,
      { setDefaultLang: jest.fn(), use: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any
    )
  })

  it.each(['yes', 'YES', ' Yes '])('requires a certificate for %p', certificateRequired => {
    component.eventData = { certificateRequired }

    expect(component.isCertificateRequired).toBe(true)
  })

  it.each(['no', '', undefined, null, true])('does not require a certificate for %p', certificateRequired => {
    component.eventData = { certificateRequired }

    expect(component.isCertificateRequired).toBe(false)
  })
})
