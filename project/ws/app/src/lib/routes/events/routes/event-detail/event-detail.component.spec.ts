import { EventDetailComponent } from './event-detail.component'
import { of, throwError, Subject } from 'rxjs'
import * as _ from 'lodash'
import * as fileSaver from 'file-saver'

// Mock services
jest.mock('@angular/router', () => ({
  ActivatedRoute: jest.fn().mockImplementation(() => ({
    params: of({ eventId: 'test-event-id' }),
    parent: {
      snapshot: {
        data: {
          pageData: {
            data: {
              enrollFlowItems: ['webinar', 'karmayogiTalks'],
              discussWidgetData: {
                newCommentSection: {
                  commentTreeData: { entityId: '' },
                  commentBox: { placeholder: '' }
                },
                commentsList: {
                  repliesSection: {
                    newCommentReply: {
                      commentTreeData: { entityId: '' }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }))
}))

jest.mock('../../services/events.service', () => ({
  // plain function, no Angular/HTTP: keep the real one
  needsEnrollCount: (eventData: any) => String(eventData?.typeofEvent || '').toLowerCase() === 'live'
    && String(eventData?.resourceType || '').toLowerCase() === 'samuhik charcha',
  EventService: jest.fn().mockImplementation(() => ({
    getEventData: jest.fn(),
    getIsEnrolled: jest.fn(),
    eventData: {}
  }))
}))

jest.mock('@ngx-translate/core', () => ({
  TranslateService: jest.fn().mockImplementation(() => ({
    setDefaultLang: jest.fn(),
    use: jest.fn()
  }))
}))

jest.mock('@sunbird-cb/utils-v2', () => ({
  MultilingualTranslationsService: jest.fn().mockImplementation(() => ({
    translateActualLabel: jest.fn().mockReturnValue('Translated Label'),
    languageSelectedObservable: new Subject()
  })),
  ConfigurationsService: jest.fn().mockImplementation(() => ({
    userProfile: {
      userId: 'test-user-id'
    },
    unMappedUser: {
      identifier: 'test-user-id'
    },
    compentency: {
      v6: {
        vKey: 'competencies_v6',
        vCompetencyArea: 'area',
        vCompetencyTheme: 'theme',
        vCompetencySubTheme: 'subtheme'
      }
    },
    netcoreConfig: {
      netcoreWebConfig: {
        isActive: true,
        events: {
          content_view: {
            isActive: true
          }
        }
      }
    }
  }))
}))

// the component only needs CertificateDialogComponent from here (plus types); the real module pulls in the whole UI library
jest.mock('@sunbird-cb/collection', () => ({
  CertificateDialogComponent: class CertificateDialogComponent {},
}))

jest.mock('@sunbird-cb/consumption', () => ({
  WidgetContentLibService: jest.fn().mockImplementation(() => ({
    downloadCert: jest.fn()
  }))
}))

jest.mock('@angular/material/snack-bar', () => ({
  MatSnackBar: jest.fn().mockImplementation(() => ({
    open: jest.fn()
  }))
}))

jest.mock('@angular/material/dialog', () => ({
  MatDialog: jest.fn().mockImplementation(() => ({
    open: jest.fn()
  }))
}))

jest.mock('../../../../routes/services/netcore.service', () => ({
  NetCoreService: jest.fn().mockImplementation(() => ({
    trackEventForContentAndEvent: jest.fn()
  }))
}))

jest.mock('@sunbird-cb/collection', () => ({
  CertificateDialogComponent: jest.fn()
}))

// Mock fileSaver
jest.mock('file-saver', () => ({
  saveAs: jest.fn()
}))

// Mock environment
jest.mock('src/environments/environment', () => ({
  environment: {
    compentencyVersionKey: 'v6'
  }
}))

// Mock window.location
window.location = { href: 'https://test-url.com' } as any

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString()
    },
    clear: () => {
      store = {}
    }
  }
})()

Object.defineProperty(window, 'localStorage', { value: localStorageMock })

describe('EventDetailComponent', () => {
  let component: EventDetailComponent
  let dialogMock: any
  let routeMock: any
  let eventServiceMock: any
  let translateServiceMock: any
  let multilingualTranslationsServiceMock: any
  let configurationsServiceMock: any
  let contentServiceMock: any
  let snackBarMock: any
  let netCoreServiceMock: any
  let routerMock: any
  let languageSelectedSubject: Subject<any>

  beforeEach(() => {
    // Clear mocks and reset component for each test
    jest.clearAllMocks()

    // Initialize subject for language selection events
    languageSelectedSubject = new Subject<any>()

    // Initialize mock services
    dialogMock = {
      open: jest.fn()
    }

    routeMock = {
      params: of({ eventId: 'test-event-id' }),
      parent: {
        snapshot: {
          data: {
            pageData: {
              data: {
                enrollFlowItems: ['webinar', 'karmayogiTalks'],
                discussWidgetData: {
                  newCommentSection: {
                    commentTreeData: { entityId: '' },
                    commentBox: { placeholder: '' }
                  },
                  commentsList: {
                    repliesSection: {
                      newCommentReply: {
                        commentTreeData: { entityId: '' }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    eventServiceMock = {
      getEventData: jest.fn().mockReturnValue(of({
        result: {
          event: {
            identifier: 'test-event-id',
            name: 'Test Event',
            resourceType: 'webinar',
            startDate: '2025-03-20',
            endDate: '2025-03-20',
            startTime: '09:00+05:30',
            endTime: '17:00+05:30',
            creatorDetails: '{"name":"Test Creator"}',
            competencies_v6: [
              { area: 'TestArea', theme: 'TestTheme', subtheme: 'TestSubTheme' }
            ],
            duration: 480,
            sourceName: 'Test Source',
            appIcon: 'test-icon-url'
          }
        }
      })),
      getIsEnrolled: jest.fn().mockReturnValue(of({
        result: {
          events: [
            {
              contentId: 'test-event-id',
              issuedCertificates: [{ identifier: 'cert-123' }],
              completionPercentage: 85.5,
              status: 2
            }
          ]
        }
      })),
      eventData: {}
    }

    translateServiceMock = {
      setDefaultLang: jest.fn(),
      use: jest.fn()
    }

    multilingualTranslationsServiceMock = {
      translateActualLabel: jest.fn().mockReturnValue('Translated Label'),
      languageSelectedObservable: languageSelectedSubject
    }

    configurationsServiceMock = {
      userProfile: {
        userId: 'test-user-id'
      },
      unMappedUser: {
        identifier: 'test-user-id'
      },
      compentency: {
        v6: {
          vKey: 'competencies_v6',
          vCompetencyArea: 'area',
          vCompetencyTheme: 'theme',
          vCompetencySubTheme: 'subtheme'
        }
      },
      netcoreConfig: {
        netcoreWebConfig: {
          isActive: true,
          events: {
            content_view: {
              isActive: true
            }
          }
        }
      }
    }

    contentServiceMock = {
      downloadCertV2: jest.fn().mockReturnValue(of({
        result: {
          printUri: 'test-cert-uri'
        }
      }))
    }

    snackBarMock = {
      open: jest.fn()
    }

    netCoreServiceMock = {
      trackEventForContentAndEvent: jest.fn()
    }

    routerMock = {
      navigate: jest.fn(),
      navigateByUrl: jest.fn()
    }

    // Create component with mocked dependencies
    component = new EventDetailComponent(
      dialogMock,
      routeMock,
      eventServiceMock,
      translateServiceMock,
      multilingualTranslationsServiceMock,
      configurationsServiceMock,
      snackBarMock,
      netCoreServiceMock,
      contentServiceMock,
      routerMock
    )

    // Setup DOM elements that would normally be provided by ViewChild
    component.toastSuccess = { nativeElement: {} } as any
    component.toastError = { nativeElement: {} } as any
  })

  it('should create the component', () => {
    expect(component).toBeTruthy()
  })

  it('should initialize with language from localStorage', () => {
    // Setup localStorage with a language
    localStorageMock.setItem('websiteLanguage', 'fr')

    // Re-create component to trigger constructor
    component = new EventDetailComponent(
      dialogMock,
      routeMock,
      eventServiceMock,
      translateServiceMock,
      multilingualTranslationsServiceMock,
      configurationsServiceMock,
      snackBarMock,
      netCoreServiceMock,
      contentServiceMock,
      routerMock
    )

    expect(translateServiceMock.setDefaultLang).toHaveBeenCalledWith('en')
    expect(translateServiceMock.use).toHaveBeenCalledWith('fr')
  })

  it('should update language when language is selected', () => {
    // Setup localStorage with a language
    localStorageMock.setItem('websiteLanguage', 'es')

    // Trigger language selection event
    languageSelectedSubject.next('language-changed')

    expect(translateServiceMock.setDefaultLang).toHaveBeenCalledWith('en')
    expect(translateServiceMock.use).toHaveBeenCalledWith('es')
  })

  it('should determine if event is part of enrollment flow', () => {
    component.eventData = {
      resourceType: 'webinar'
    }
    component.enrollFlowItems = ['webinar', 'karmayogiTalks']

    expect(component.isenrollFlow).toBe(true)

    component.eventData.resourceType = 'other-type'
    expect(component.isenrollFlow).toBe(false)

    component.enrollFlowItems = []
    expect(component.isenrollFlow).toBe(false)
  })

  // the default mock event runs 2025-03-20, 09:00-17:00 (times read as local time)
  describe('event timing', () => {
    afterEach(() => jest.useRealTimers())

    it('should initialize event data and mark an event in progress as current', () => {
      jest.useFakeTimers().setSystemTime(new Date('2025-03-20T12:00:00'))
      const loadCompetenciesSpy = jest.spyOn(component, 'loadCompetencies').mockImplementation(() => { })

      component.ngOnInit()

      expect(component.eventId).toBe('test-event-id')
      expect(eventServiceMock.getEventData).toHaveBeenCalledWith('test-event-id')
      expect(component.eventData.creatorDetails).toEqual({ name: 'Test Creator' })
      expect(component.currentEvent).toBe(true)
      expect(component.pastEvent).toBe(false)
      expect(loadCompetenciesSpy).toHaveBeenCalled()
    })

    it('should mark an event that has ended as past', () => {
      jest.useFakeTimers().setSystemTime(new Date('2025-03-22T00:00:00'))
      jest.spyOn(component, 'loadCompetencies').mockImplementation(() => { })

      component.ngOnInit()

      expect(component.pastEvent).toBe(true)
      expect(component.currentEvent).toBe(false)
    })
  })

  it('should format custom date correctly', () => {
    const result = component.customDateFormat('2025-03-20', '09:00+05:30')
    expect(result).toBe('2025-03-20 09:00')
  })



  it('should handle YouTube player state changes', () => {
    const eventData = { data: 1 } // 1 is YT.PlayerState.PLAYING
    component.onStateChange(eventData)
    expect(component.ytEvent).toBe(1)
  })

  describe('handleOpenCertificateDialog', () => {
    const enrolled = () => ({
      contentId: 'do_event',
      batchId: 'batch-1',
      certificateObj: { certId: 'cert-123', certData: '' },
    })

    it('fetches the certificate for this user and event, then opens it', () => {
      component.enrolledEvent = enrolled()

      component.handleOpenCertificateDialog()

      expect(contentServiceMock.downloadCertV2).toHaveBeenCalledWith({
        request: { courseId: 'do_event', batchId: 'batch-1', userId: 'test-user-id' },
      })
      expect(component.downloadCertificateBool).toBe(false)
      expect(component.enrolledEvent.certificateObj.certData).toBe('test-cert-uri')
      expect(dialogMock.open).toHaveBeenCalled()
      expect(dialogMock.open.mock.calls[0][1].data).toEqual({ cet: 'test-cert-uri', certId: 'cert-123' })
    })

    it('shows an error when the download fails', () => {
      component.enrolledEvent = enrolled()
      contentServiceMock.downloadCertV2 = jest.fn().mockReturnValue(throwError(() => new Error('Download error')))

      component.handleOpenCertificateDialog()

      expect(component.downloadCertificateBool).toBe(false)
      expect(snackBarMock.open).toHaveBeenCalledWith('Unable to view certificate due to an error.')
      expect(dialogMock.open).not.toHaveBeenCalled()
    })

    it('says so when no certificate is returned', () => {
      component.enrolledEvent = enrolled()
      contentServiceMock.downloadCertV2 = jest.fn().mockReturnValue(of({ result: {} }))

      component.handleOpenCertificateDialog()

      expect(snackBarMock.open).toHaveBeenCalledWith('Certificate not available.')
      expect(dialogMock.open).not.toHaveBeenCalled()
    })

    it('does not call the API without the event id', () => {
      component.enrolledEvent = { certificateObj: { certId: 'cert-123' } }

      component.handleOpenCertificateDialog()

      expect(contentServiceMock.downloadCertV2).not.toHaveBeenCalled()
      expect(snackBarMock.open).toHaveBeenCalledWith('Missing required information to fetch certificate.')
    })
  })

  it('should translate labels correctly', () => {
    const result = component.translateLabels('testLabel', 'testType')
    expect(multilingualTranslationsServiceMock.translateActualLabel).toHaveBeenCalledWith('testLabel', 'testType', '')
    expect(result).toBe('Translated Label')
  })

  it('should handle enrollment status change', () => {
    // Setup discussion widget
    component.discussWidgetData = {
      enrolledContent: false,
      newCommentSection: {
        commentBox: { placeholder: '' }
      }
    } as any

    // Call method with true (enrolled)
    component.enrollEvent(true)

    // Verify state was updated
    expect(component.isEnrolled).toBe(true)
    expect(component.discussWidgetData.enrolledContent).toBe(true)
    expect(component.discussWidgetData.newCommentSection.commentBox.placeholder).toBe('Start a discussion')
  })

  it('should return correct file icon based on file extension', () => {
    expect(component.fileImage('document.ppt')).toBe('/assets/icons/ppt.svg')
    expect(component.fileImage('document.doc')).toBe('/assets/icons/doc.svg')
    expect(component.fileImage('document.pdf')).toBe('/assets/icons/pdf.svg')
    expect(component.fileImage('document.txt')).toBe('/assets/icons/pdf.svg') // Default case
  })

  it('should generate material name from URL', () => {
    expect(component.genrateMaterialName('path_to_file_document.pdf')).toBe('document.pdf')
    expect(component.genrateMaterialName('')).toBe('')
  })

  it('should download PDF file using fileSaver', () => {
    const handout = {
      content: 'file-url',
      title: 'test-document.pdf'
    }

    component.downloadPDF(handout)

    expect(fileSaver.saveAs).toHaveBeenCalledWith('file-url', 'test-document.pdf')
  })

  it('should check if string is valid JSON', () => {
    expect(component.checkValidJSON('{"key":"value"}')).toBe(true)
    expect(component.checkValidJSON('invalid json')).toBe(false)
  })





  it('should handle showing competencies by area', () => {
    // Setup competency data
    const competencyItem = {
      key: 'Area1',
      value: {
        'Theme1': ['SubTheme1', 'SubTheme2'],
        'Theme2': ['SubTheme3']
      }
    }

    // Setup strip for transformed widgets
    component.strip = {
      key: 'testStrip',
      logo: '',
      title: 'Test Strip',
      stripTitleLink: {
        link: '',
        icon: '',
      },
      sliderConfig: {
        showNavs: true,
        showDots: false,
      },
      loader: true,
      stripBackground: '',
      titleDescription: 'Test Description',
      stripConfig: {
        cardSubType: 'standard',
      },
      viewMoreUrl: {
        path: '',
        viewMoreText: 'Show all',
        queryParams: '',
      },
      tabs: [],
      filters: []
    }

    // Spy on transformCompetenciesToWidget
    const transformSpy = jest.spyOn(component as any, 'transformCompetenciesToWidget').mockReturnValue([
      { widgetType: 'card', widgetData: { content: { key: 'Theme1' } } }
    ])

    // Call method
    component.handleShowCompetencies(competencyItem)

    // Verify state was updated
    expect(component.competencySelected).toBe('Area1')

    // Verify transformation was called with correct data
    expect(transformSpy).toHaveBeenCalledWith(
      'Area1',
      [
        { key: 'Theme1', value: ['SubTheme1', 'SubTheme2'] },
        { key: 'Theme2', value: ['SubTheme3'] }
      ],
      component.strip
    )

    // Verify loaderWidgets was set
    expect(component.strip.loaderWidgets).toEqual([
      { widgetType: 'card', widgetData: { content: { key: 'Theme1' } } }
    ])
  })

  it('should transform competencies to widgets', () => {
    // Setup test data
    const competencyArea = 'Area1'
    const competencyArr = [
      { key: 'Theme1', value: ['SubTheme1', 'SubTheme2'] },
      { key: 'Theme2', value: ['SubTheme3'] }
    ]
    const strip = {
      key: 'testStrip',
      customeClass: 'test-class'
    } as any

    // Call private method
    const result = (component as any).transformCompetenciesToWidget(
      competencyArea,
      competencyArr,
      strip
    )

    // Verify result
    expect(result.length).toBe(2)
    expect(result[0].widgetType).toBe('card')
    expect(result[0].widgetSubType).toBe('competencyCard')
    expect(result[0].widgetData.content).toEqual(competencyArr[0])
    expect(result[0].widgetData.competencyArea).toBe('Area1')
    expect(result[0].widgetData.cardCustomeClass).toBe('test-class')
    expect(result[0].widgetData.context.pageSection).toBe('testStrip')
    expect(result[0].widgetData.context.position).toBe(0)
  })

  it('should convert seconds to human-readable time format', () => {
    // Test hours, minutes, seconds
    expect(component.secondsToTime(3661)).toBe('1 hour, 1 minute, 1 second')

    // Test plural forms
    expect(component.secondsToTime(7322)).toBe('2 hours, 2 minutes, 2 seconds')

    // Test with only minutes and seconds
    expect(component.secondsToTime(65)).toBe('1 minute, 5 seconds')

    // Test with only seconds
    expect(component.secondsToTime(45)).toBe('45 seconds')

    // Test with zero
    expect(component.secondsToTime(0)).toBe('')
  })

  describe('certificateDisabled (page config disableCertificateEventTypes)', () => {
    it.each([
      [['Workshop'], 'Workshop', true],
      [['workshop'], 'Workshop', true],
      [[' WORKSHOP '], 'workshop', true],
      [['Workshop'], 'Webinar', false],
      [undefined, 'Workshop', false],
      [[], 'Workshop', false],
      [['Workshop'], undefined, false],
    ])('types %j, event %s -> %s', (types, resourceType, hidden) => {
      component.pageData = types === undefined ? {} : { disableCertificateEventTypes: types }
      component.eventData = { resourceType }
      expect(component.certificateDisabled).toBe(hidden)
    })
  })

  describe('isCertificateRequired', () => {
    it.each(['yes', 'YES', ' Yes '])('returns true for %p', certificateRequired => {
      component.eventData = { certificateRequired }

      expect(component.isCertificateRequired).toBe(true)
    })

    it.each(['no', '', undefined, null, true])('returns false for %p', certificateRequired => {
      component.eventData = { certificateRequired }

      expect(component.isCertificateRequired).toBe(false)
    })
  })

  describe('showCertificate', () => {
    it('shows an issued certificate even when certificateRequired is missing', () => {
      component.eventData = {}
      component.enrolledEvent = { certificateObj: { certId: 'cert-1', certData: '' } }

      expect(component.showCertificate).toBe(true)
    })

    it('shows when the event requires a certificate', () => {
      component.eventData = { certificateRequired: 'Yes' }
      component.enrolledEvent = {}

      expect(component.showCertificate).toBe(true)
    })

    it('hides when no certificate is issued and none is required', () => {
      component.eventData = { certificateRequired: 'No' }
      component.enrolledEvent = {}

      expect(component.showCertificate).toBe(false)
    })
  })
})
