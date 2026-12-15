import { APP_BASE_HREF } from '@angular/common'
import { HttpClient, HttpHeaders } from '@angular/common/http'
import { Inject, Injectable } from '@angular/core'
import { MatIconRegistry } from '@angular/material/icon'
import { DomSanitizer } from '@angular/platform-browser'
import {
  hasUnitPermission,
  WidgetResolverService,
} from '@sunbird-cb/resolver'
import {
  ConfigurationsService,
  LoggerService,
  NsAppsConfig,
  NsInstanceConfig,
  UserPreferenceService,
  WidgetEnrollService,
  DomainConfService,
} from '@sunbird-cb/utils-v2'
import { environment } from '../../environments/environment'
/* tslint:disable */
import _ from 'lodash'
import { firstValueFrom, forkJoin, of } from 'rxjs'
import { catchError, map } from 'rxjs/operators'
import { v4 as uuid } from 'uuid'
import { BtnSettingsService, EnrollmentSummaryStateService, NPSGridService } from '@sunbird-cb/collection'
import moment from 'moment'
import { TranslateService } from '@ngx-translate/core'
import { SbUiResolverService } from '@sunbird-cb/resolver-v2'
import { CommonMethodsService } from '@sunbird-cb/consumption'
import { NetCoreService } from './netcore.service'
import { CommonDataService } from './common-data.service'
import { FormEnvConfigService, matchesCurrentPortal } from './form-env-config.service'
import { FormConfigService } from '@sunbird-cb/consumption'
/* tslint:enable */

// global-config apicache key with how long (seconds) the saved enrolment summary is reused
const ENROLLMENT_SUMMARY_CACHE_KEY = 'summaryTime'

/** Body class that un-hides UserWay's floating accessibility icon (see #userwayAccessibilityIcon in styles.scss) */
export const SHOW_ACCESSIBILITY_ICON_CLASS = 'show-accessibility-icon'

/**
 * UserWay's floating icon is hidden by default (the profile menu has an Accessibility entry instead).
 * global-web config `components.accessibilityWidget.showFloatingIcon: true` brings it back on every page.
 */
export function applyAccessibilityIconConfig(globalConfig: any): void {
  const show = globalConfig?.components?.accessibilityWidget?.showFloatingIcon === true
  document.body.classList.toggle(SHOW_ACCESSIBILITY_ICON_CLASS, show)
}

/**
 * Login (`keycloak.url`, `keycloak.url2`) goes through the portal the user is on. application.config.json can
 * carry another environment's host (UAT has been serving production's), which sends a logged-out user to that
 * environment's login. When the loaded environment is this portal's (its `sitePath` matches), the host of those
 * URLs is replaced with this portal's origin; the path and query are kept. Otherwise nothing changes.
 */
export function alignLoginWithPortal(appConfig: any, env: any = environment): void {
  const keycloak = appConfig && appConfig.keycloak
  if (!keycloak || !matchesCurrentPortal(env)) {
    return
  }
  const origin = window.location.origin;
  (['url', 'url2'] as const).forEach(key => {
    const value = keycloak[key]
    if (typeof value === 'string' && /^https?:\/\//i.test(value)) {
      try {
        const url = new URL(value)
        if (url.origin !== origin) {
          keycloak[key] = `${origin}${url.pathname}${url.search}`
        }
      } catch {
        // not a URL: leave it
      }
    }
  })
}

@Injectable({
  providedIn: 'root',
})
export class InitService {
  private baseUrl = this.configSvc.baseUrl
  updateProfileSubscription: any | null = null
  // one user read per init, shared by the form selection and fetchStartUpDetails
  private userRead: Promise<any> | null = null

  httpOptions = {
    headers: new HttpHeaders({
      wid: 'cc0c1749-4c47-49c8-9f46-2bbdd42ef877',
    }),
  }

  isAnonymousTelemetry = window.location.href.includes('/public/') || window.location.href.includes('&preview=true')
    || window.location.href.includes('/certs') || window.location.href.includes('/achievements') || window.location.href.includes('/crp/')

  constructor(
    private logger: LoggerService,
    private configSvc: ConfigurationsService,
    private domainConfSvc: DomainConfService,
    private widgetResolverService: WidgetResolverService,
    private sbUiResolverService: SbUiResolverService,
    private settingsSvc: BtnSettingsService,
    private userPreference: UserPreferenceService,
    private http: HttpClient,
    private npsSvc: NPSGridService,
    private translate: TranslateService,
    private enrollSvc: WidgetEnrollService,
    private netCoreService: NetCoreService,
    private commonDataSvc: CommonDataService,
    private formConfigSvc: FormConfigService,
    private formConfigService: FormEnvConfigService,
    private readonly enrollmentSummaryState: EnrollmentSummaryStateService,
    private commonMethodsSvc: CommonMethodsService,

    @Inject(APP_BASE_HREF) private baseHref: string,
    domSanitizer: DomSanitizer,
    iconRegistry: MatIconRegistry,
  ) {
    this.configSvc.isProduction = environment.production

    // Register pin icon for use in Knowledge Board
    // Usage: <mat-icon svgIcon="pin"></mat-icon>
    iconRegistry.addSvgIcon(
      'pin',
      domSanitizer.bypassSecurityTrustResourceUrl('fusion-assets/icons/pin.svg'),
    )
    iconRegistry.addSvgIcon(
      'facebook',
      domSanitizer.bypassSecurityTrustResourceUrl('fusion-assets/icons/facebook.svg'),
    )
    iconRegistry.addSvgIcon(
      'linked-in',
      domSanitizer.bypassSecurityTrustResourceUrl('fusion-assets/icons/linked-in.svg'),
    )
    iconRegistry.addSvgIcon(
      'twitter',
      domSanitizer.bypassSecurityTrustResourceUrl('fusion-assets/icons/twitter.svg'),
    )
    iconRegistry.addSvgIcon(
      'category_xs',
      domSanitizer.bypassSecurityTrustResourceUrl('fusion-assets/icons/category_xs.svg'),
    )
    iconRegistry.addSvgIcon(
      'category_m',
      domSanitizer.bypassSecurityTrustResourceUrl('fusion-assets/icons/category_m.svg'),
    )
    iconRegistry.addSvgIcon(
      'hubs',
      domSanitizer.bypassSecurityTrustResourceUrl('fusion-assets/icons/hubs.svg'),
    )
    iconRegistry.addSvgIcon(
      'verified',
      domSanitizer.bypassSecurityTrustResourceUrl('fusion-assets/icons/verified.svg'),
    )
    iconRegistry.addSvgIcon(
      'info-outline',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/icon-wrapper.svg'),
    )
    iconRegistry.addSvgIcon(
      'video-library',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/video-library.svg'),
    )
    iconRegistry.addSvgIcon(
      'school-search',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/school-grey.svg'),
    )
    iconRegistry.addSvgIcon(
      'calender-event',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/event-grey.svg'),
    )
    iconRegistry.addSvgIcon(
      'people-search',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/group-grey.svg'),
    )
    iconRegistry.addSvgIcon(
      'menu_book',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/knowledge-resources-grey.svg'),
    )
    iconRegistry.addSvgIcon(
      'diversity_3',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/Jan-karmayogi-grey.svg'),
    )
    iconRegistry.addSvgIcon(
      'handshake',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/handshake.svg'),
    )
    iconRegistry.addSvgIcon(
      'certificate',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/certificate.svg'),
    )
    iconRegistry.addSvgIcon(
      'download',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/download.svg'),
    )
    iconRegistry.addSvgIcon(
      'course-cataloguee',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/hubs/course-cataloguee.svg'),
    )
    iconRegistry.addSvgIcon(
      'chat',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/edit.svg'),
    )
    iconRegistry.addSvgIcon(
      'content-locked',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/content-locked.svg'),
    )
    iconRegistry.addSvgIcon(
      'approved-icon',
      domSanitizer.bypassSecurityTrustResourceUrl('assets/icons/approved.svg'),
    )
  }

  get isAnonymousTelemetryRequired(): boolean {
    this.isAnonymousTelemetry = window.location.href.includes('/public/') || window.location.href.includes('/helpcenter')
      || window.location.href.includes('&preview=true') || window.location.href.includes('/certs') || window.location.href.includes('/achievements') || window.location.href.includes('/crp/')
    return this.isAnonymousTelemetry
  }

  async init() {
    if (this.updateProfileSubscription) {
      this.updateProfileSubscription.unsubscribe()
    }
    // to update the profile from user read api
    this.updateProfileSubscription = this.configSvc.updateProfileObservable.subscribe(async (value: boolean) => {
      if (value) {
        await this.fetchUserDetails()

      }
    })
    // public / preview / creator (editMode) routes have no auth session:
    //  - skip the protected global-config form call
    //  - application-config is loaded from the static json (form read only on normal routes)
    const href = window.location.href
    // /public/welcome is the authenticated Parichay onboarding callback (it already uses the
    // session environment and profile reads below), so it must load the logged-in form config.
    const isAuthenticatedWelcome = window.location.pathname.replace(/\/+$/, '') === '/public/welcome'
    const isPublicPreviewOrCreator = (href.includes('/public/') && !isAuthenticatedWelcome)
      || href.includes('&preview=true')
      || href.includes('editMode=true')
      || window.location.href.includes('/helpcenter')
      || window.location.href.includes('/certs')
      || window.location.href.includes('/achievements')
      || window.location.href.includes('/crp/')
    this.userRead = null
    let user: any = null
    // environment values come first: everything after this (form reads, user read) runs on them
    await this.loadEnvironment()
    if (!isPublicPreviewOrCreator) {
      // the user is read first: the global-web and application config forms are picked from it
      user = await this.prefetchUser()
      await this.globalConfigData(user)
    }
    await this.fetchDefaultConfig(isPublicPreviewOrCreator, user)

    // Invalid User
    try {
      const path = window.location.pathname
      const isPublic = window.location.href.includes('/public/') || window.location.href.includes('/helpcenter')
        || window.location.href.includes('&preview=true') || window.location.href.includes('/certs') || window.location.href.includes('/achievements') || window.location.href.includes('/crp/')
      this.setTelemetrySessionId()
      if (!path.startsWith('/public') && !isPublic) {
        await this.fetchStartUpDetails()
        this.loadEnrollmentSummaryInBackground()
        // the content dictionary is not preloaded: ContentDictionaryService fetches it on the
        // first lookup, so routes that never show a content card (TOC, profile) skip it

      } else if (path.includes('/public/welcome')) {
        await this.fetchStartUpDetails()
      } else if (window.location.href.includes('editMode=true') && window.location.href.includes('_rc')) {
        await this.fetchStartUpDetails()
      }

      // detail: depends only on userID
    } catch (e) {
      await this.formConfigService.loadPublicEnvironmentConfig()
      this.settingsSvc.initializePrefChanges(environment.production)
      this.updateNavConfig()
      this.isAnonymousTelemetry = true
      this.updateTelemetryConfig()
      this.logger.info('Not Authenticated')
      await this.initFeatured()
      return false

    }
    try {
      await this.initFeatured()
    } catch (e) {
      this.logger.warn(
        'Initialization process encountered some error. Application may not work as expected',
        e,
      )
      this.settingsSvc.initializePrefChanges(environment.production)
    }
    this.updateNavConfig()
    if (
      !(
        window.location.href.includes('/public/') ||
        window.location.href.includes('/crp/') ||
        window.location.href.includes('/certs') ||
        window.location.href.includes('/achievements') ||
        window.location.href.includes('/viewer') || window.location.href.includes('/helpcenter')
      )
    ) {
      await this.logFirstLogin()
    }
    return true
  }
  async initFeatured() {
    /**
     * Wait for the widgets and get the list of restricted widgets
     */
    this.widgetResolverService.initialize(
      this.configSvc.restrictedWidgets,
      this.configSvc.userRoles,
      this.configSvc.userGroups,
      this.configSvc.restrictedFeatures,
    )
    this.sbUiResolverService.initialize(
      this.configSvc.restrictedWidgets,
      this.configSvc.userRoles,
      this.configSvc.userGroups,
      this.configSvc.restrictedFeatures,
    )
    /**
     * Wait for the instance config and after that
     */
    this.updateTelemetryConfig()

    // Apply the settings using settingsService
    this.settingsSvc.initializePrefChanges(environment.production)
    this.userPreference.initialize()

    // lang selection
    // Always establish the fallback first. The use() branches below load a language chosen from the
    // profile or localStorage; if that file 404s (unknown / stale code) the service is left with no
    // translations at all and every key renders raw, because ngx-translate only falls back when a
    // defaultLang is set
    this.translate.setDefaultLang('en')
    if (this.configSvc.instanceConfig && this.configSvc.instanceConfig.isMultilingualEnabled) {
      if (this.configSvc.unMappedUser) {
        if (this.configSvc.unMappedUser.profileDetails
          && this.configSvc.unMappedUser.profileDetails.additionalProperties
          && this.configSvc.unMappedUser.profileDetails.additionalProperties.webPortalLang) {
          const lang = this.configSvc.unMappedUser.profileDetails.additionalProperties.webPortalLang
          this.translate.use(lang)
          localStorage.setItem('websiteLanguage', lang)
        } else {
          if (localStorage.getItem('websiteLanguage')) {
            let lang = JSON.stringify(localStorage.getItem('websiteLanguage'))
            lang = lang.replace(/\"/g, '')
            this.translate.use(lang)
          } else {
            this.translate.setDefaultLang('en')
            localStorage.setItem('websiteLanguage', 'en')
          }
        }
      } else if (localStorage.getItem('websiteLanguage')) {
        let lang = JSON.stringify(localStorage.getItem('websiteLanguage'))
        lang = lang.replace(/\"/g, '')
        this.translate.use(lang)
      } else {
        this.translate.setDefaultLang('en')
        localStorage.setItem('websiteLanguage', 'en')
      }
    } else {
      this.translate.setDefaultLang('en')
      localStorage.setItem('websiteLanguage', 'en')
    }
  }

  private async fetchDefaultConfig(useStaticConfig = false, user: any = null): Promise<NsInstanceConfig.IConfig> {
    let publicConfig: NsInstanceConfig.IConfig | any
    try {
      if (useStaticConfig) {
        // public / preview / creator routes: load the static json, skip the protected form read
        publicConfig = await firstValueFrom(this.http
          .get<NsInstanceConfig.IConfig>(`${this.baseUrl}/application.config.json`))
      } else {
        const clientVersion = this.configSvc?.globalConfig?.formClientVersion?.['application-config-web'] || 1.0
        const response: any = await firstValueFrom(
          this.formConfigSvc.getForm(user, 'portal', 'application-config-web', clientVersion))
        publicConfig = response?.result?.data || response?.result?.form?.data
      }
      if (!publicConfig) {
        throw new Error('InitService: Empty application config received from form API')
      }
    } catch (e) {
      console.error('InitService: Failed to load application config from form API, falling back to static file', e)
      publicConfig = await firstValueFrom(this.http
        .get<NsInstanceConfig.IConfig>(`${this.baseUrl}/application.config.json`))
    }
    alignLoginWithPortal(publicConfig)
    if (publicConfig.npsCategory) {
      localStorage.setItem('npsCategory', publicConfig.npsCategory)
    }
    this.configSvc.instanceConfig = publicConfig
    this.configSvc.rootOrg = publicConfig.rootOrg
    this.configSvc.org = publicConfig.org
    // TODO: set one org as default org :: use user preference
    this.configSvc.activeOrg = publicConfig.org[0]
    this.configSvc.appSetup = publicConfig.appSetup
    this.configSvc.positions = publicConfig.positions
    this.configSvc.compentency = publicConfig.compentency
    this.configSvc.portalUrls = publicConfig.portalUrls
    this.configSvc.completionSurvey = publicConfig.completionSurvey
    this.updateAppIndexMeta()
    this.updateTelemetryConfig()
    this.configSvc.appsConfig = this.processAppsConfig(publicConfig)
    this.configSvc.overrideThemeChanges = publicConfig.overrideThemeChanges
    this.configSvc.profileTimelyNudges = publicConfig.profileTimelyNudges
    this.configSvc['headerFooterConfigData'] = publicConfig.headerFooterConfigData
    // global-web `features.netcore` can switch Netcore off: isActive false turns off every Netcore call that checks it
    this.configSvc.netcoreConfig = this.applyNetcoreSwitch(publicConfig.netcoreConfig)
    if (publicConfig && publicConfig?.iGOTAI && publicConfig?.iGOTAI?.web) {
      this.configSvc.iGOTAIConfig = publicConfig.iGOTAI.web
    }
    return publicConfig
  }

  /**
   * Loads the environment config before anything else in init. Routes that go on to read the
   * user (the same ones that call fetchStartUpDetails below) have a session and use the
   * protected read; the rest have none - the protected read would 419 - so use the public one.
   */
  private async loadEnvironment(): Promise<void> {
    const href = window.location.href
    const path = window.location.pathname
    const isPublic = href.includes('/public/') || href.includes('/helpcenter') || href.includes('&preview=true')
      || href.includes('/certs') || href.includes('/achievements') || href.includes('/crp/')
    const hasSession = (!path.startsWith('/public') && !isPublic)
      || path.includes('/public/welcome')
      || (href.includes('editMode=true') && href.includes('_rc'))
    if (hasSession) {
      await this.formConfigService.loadEnvironmentConfig()
    } else {
      await this.formConfigService.loadPublicEnvironmentConfig()
    }
  }

  private async globalConfigData(user: any): Promise<any> {
    try {
      const response: any = await firstValueFrom(this.formConfigSvc.getForm(user, 'portal', 'global-web', 2.0))
      this.configSvc.globalConfig = response.result.data
      applyAccessibilityIconConfig(this.configSvc.globalConfig)
    } catch (e) {
      // the global-web form config is mandatory — when the API fails the app
      // must show the error screen instead of silently running on a stale
      // static fallback (root.component renders the error screen off this flag)
      console.error('InitService: Failed to load global config', e)
      this.configSvc.globalConfig = {}
      this.configSvc.globalConfigLoadFailed = true
    }
    return this.configSvc.globalConfig
  }

  /**
   * The enrolment summary must not block app load: fire it in the background and let the
   * widgets that read `userEnrollmentCount` show a skeleton until it settles.
   */
  loadEnrollmentSummaryInBackground(): Promise<void> {
    this.enrollmentSummaryState.start()
    return this.fetchUserEnrollDetails()
      .then(() => undefined)
      .catch((err: any) => this.logger.warn('InitService: Failed to load enrolment summary', err))
      .finally(() => {
        this.enrollmentSummaryState.done()
        // Netcore does not depend on the summary: it runs whether the summary was disabled,
        // served from the cache, fetched or failed. It waits for it only because the netcore
        // user sync reads the userEnrollmentCount the summary writes
        this.setupNetcore()
      })
  }

  private async fetchUserEnrollDetails(): Promise<NsInstanceConfig.IConfig> {
    const enrollmentSummaryConfig = this.configSvc.globalConfig?.apis?.user?.userEnrollmentSummary
    if (!enrollmentSummaryConfig?.enabled) {
      return {} as NsInstanceConfig.IConfig
    }
    const userId = this.configSvc.userProfile?.userId
    // the summary saved in localStorage (userEnrollmentCount) is still fresh for this user:
    // the widgets read it from there, so skip the API
    if (localStorage.getItem('userEnrollmentCount')
      && this.commonMethodsSvc.isApiCacheValid(ENROLLMENT_SUMMARY_CACHE_KEY, userId)) {
      return {} as NsInstanceConfig.IConfig
    }
    const eventEnrollConfig = this.configSvc.globalConfig?.apis?.user?.eventEnroll
    // the course summary and the event summary are independent APIs — fire them together
    // and merge both into the single `userEnrollmentCount` cache the widgets read from.
    // Each stream swallows its own error so one failing API does not drop the other's data
    const courseStats$ = this.enrollSvc.fetchEnrollStats(userId, enrollmentSummaryConfig.url)
      .pipe(catchError(() => of(null)))
    const eventStats$ = eventEnrollConfig?.enabled
      ? this.enrollSvc.fetchEventEnrollStats(eventEnrollConfig.url).pipe(catchError(() => of(null)))
      : of(null)

    const publicConfig: NsInstanceConfig.IConfig = await firstValueFrom(
      forkJoin({ courseStats: courseStats$, eventStats: eventStats$ }),
    ).then(({ courseStats: res, eventStats: eventRes }: any) => {
      let userCourseEnrolmentInfo: any = {}
      let userExternalCourseEnrolmentInfo: any = {}
      const userEventEnrolmentInfo: any = (eventRes && eventRes.result && eventRes.result.userEventEnrolmentInfo) || {}
      const eventEnrolmentCount = {
        certificate: userEventEnrolmentInfo.eventsAttended ?? 0,
        inProgress: (userEventEnrolmentInfo.eventsEnrolled ?? 0) - (userEventEnrolmentInfo.eventsAttended ?? 0),
        learningHours: userEventEnrolmentInfo.hoursSpentOnEvents ?? 0,
      }
      if (res && res.result && res.result.userCourseEnrolmentInfo) {
        const badgeCount: any = res.result.badgeCount
        userCourseEnrolmentInfo = res.result.userCourseEnrolmentInfo
        userExternalCourseEnrolmentInfo = res.result.userExternalCourseEnrolmentInfo
        userCourseEnrolmentInfo['badgeCount'] = badgeCount
        userCourseEnrolmentInfo['karmaPoints'] = userCourseEnrolmentInfo['karmaPoints'] + (userExternalCourseEnrolmentInfo['karmaPoints'] || 0)
        userCourseEnrolmentInfo['timeSpentOnCompletedCourses'] = userCourseEnrolmentInfo['timeSpentOnCompletedCourses'] + (userExternalCourseEnrolmentInfo['timeSpentOnCompletedCourses'] || 0) + (eventEnrolmentCount['learningHours'] || 0)
        userCourseEnrolmentInfo['certificatesIssued'] = userCourseEnrolmentInfo['certificatesIssued'] + (userExternalCourseEnrolmentInfo['certificatesIssued'] || 0) + (eventEnrolmentCount['certificate'] || 0)
        userCourseEnrolmentInfo['coursesInProgress'] = userCourseEnrolmentInfo['coursesInProgress'] + (userExternalCourseEnrolmentInfo['coursesInProgress'] || 0) + (eventEnrolmentCount['inProgress'] || 0)
        if (userCourseEnrolmentInfo.addinfo && Object.keys(userCourseEnrolmentInfo.addinfo).length > 0) {
          if (Object.keys(userExternalCourseEnrolmentInfo).length > 0
            && userExternalCourseEnrolmentInfo.addinfo
            && Object.keys(userExternalCourseEnrolmentInfo.addinfo).length > 0) {
            const addInfo = userExternalCourseEnrolmentInfo.addinfo
            userCourseEnrolmentInfo['addinfo']['claimedNonACBPCourseKarmaQuota'] = userCourseEnrolmentInfo['addinfo']['claimedNonACBPCourseKarmaQuota'] + (addInfo['claimedNonACBPCourseKarmaQuota'] || 0)
          }
        }
        const enrolledCourseCount = userCourseEnrolmentInfo['coursesInProgress'] + userCourseEnrolmentInfo['certificatesIssued']
        const userData = {
          enrolledCourseCount,
          userCourseEnrolmentInfo,
          userEventEnrolmentInfo,
          eventEnrolmentCount,
          mergedCountData: this.buildMergedCounts(userCourseEnrolmentInfo, eventEnrolmentCount),
        }
        localStorage.removeItem('userEnrollmentCount')
        localStorage.setItem('userEnrollmentCount', JSON.stringify(userData))
        // only a successful summary is stamped: a failed or fallback one is fetched again next load
        this.commonMethodsSvc.saveApiCacheTime(ENROLLMENT_SUMMARY_CACHE_KEY, userId)

      } else {
        // course summary failed or came back empty — still persist whatever the
        // event summary returned so the stats widgets get the event counts
        this.storeFallbackEnrollmentCount(userEventEnrolmentInfo, eventEnrolmentCount)
      }

      return res
    }).catch((_err: any) => {
      this.storeFallbackEnrollmentCount()
    }) as NsInstanceConfig.IConfig || {}
    return publicConfig
  }

  // runs once the enrolment summary has settled (loadEnrollmentSummaryInBackground), whatever its outcome
  private setupNetcore(): void {
    const netcoreDisabled = this.isNetcoreDisabled()
    if (this.configSvc.userProfile) {
      const userProfile = this.configSvc && this.configSvc.userProfile
      if (userProfile.rootOrgId) {
        // org read still runs when Netcore is off: other features read configSvc.orgReadData
        this.netCoreService.getOrgReadData(userProfile.rootOrgId).subscribe(orgData => {
          this.configSvc.orgReadData = orgData
          if (!netcoreDisabled && !(orgData && orgData['netcoreDisabled'])) {
            this.netCoreService.bootstrapNetcore()
            if (this.configSvc.netcoreConfig && this.configSvc.netcoreConfig.netcoreWebConfig
              && this.configSvc.netcoreConfig.netcoreWebConfig.isActive
            ) {
              const netCoreUserSetupFlag: any = localStorage.getItem('netCoreUserSetup') ? localStorage.getItem('netCoreUserSetup') : ''
              if (netCoreUserSetupFlag === 'false' || netCoreUserSetupFlag === false || netCoreUserSetupFlag === '') {
                this.netCoreUserLoginSetup()
              }
            }
          }
        })
      }
    }
  }

  /** global-web `features.netcore.enabled: false` turns Netcore off. Missing config = Netcore stays on */
  isNetcoreDisabled(): boolean {
    return this.configSvc.globalConfig?.features?.netcore?.enabled === false
  }

  /** The instance netcoreConfig, with `netcoreWebConfig.isActive` forced false when the global-web switch says so */
  private applyNetcoreSwitch(netcoreConfig: any): any {
    if (!this.isNetcoreDisabled()) {
      return netcoreConfig
    }
    return { ...(netcoreConfig || {}), netcoreWebConfig: { ...(netcoreConfig?.netcoreWebConfig || {}), isActive: false } }
  }

  // course + event counts merged once at init so the stats widgets only read localStorage.
  // learningHours stays a raw number — formatting (pipDuration 'hms') is the widget's job
  private buildMergedCounts(courseInfo: any = {}, eventCount: any = {}): any {
    return {
      certificate: (courseInfo.certificatesIssued || 0) + (eventCount.certificate || 0),
      inProgress: (courseInfo.coursesInProgress || 0) + (eventCount.inProgress || 0),
      learningHours: (parseFloat(courseInfo.timeSpentOnCompletedCourses) || 0)
        + (parseFloat(eventCount.learningHours) || 0),
      karmaPoints: courseInfo.karmaPoints || 0,
      badgeCount: courseInfo.badgeCount || 0,
    }
  }

  private storeFallbackEnrollmentCount(userEventEnrolmentInfo: any = {}, eventEnrolmentCount?: any) {
    const eventCount = eventEnrolmentCount || { certificate: 0, inProgress: 0, learningHours: 0 }
    const userData = {
      userEventEnrolmentInfo,
      enrolledCourseCount: 0,
      karmaPoints: 0,
      timeSpentOnCompletedCourses: 0,
      certificatesIssued: 0,
      coursesInProgress: 0,
      addinfo: {},
      eventEnrolmentCount: eventCount,
      mergedCountData: this.buildMergedCounts({}, eventCount),
    }
    localStorage.removeItem('userEnrollmentCount')
    localStorage.setItem('userEnrollmentCount', JSON.stringify(userData))
  }

  get locale(): string {
    return this.baseHref && this.baseHref.replace(/\//g, '')
      ? this.baseHref.replace(/\//g, '')
      : 'en'
  }
  private setTelemetrySessionId() {
    if (localStorage.getItem('telemetrySessionId')) {
      localStorage.removeItem('telemetrySessionId')
    }
    localStorage.setItem('telemetrySessionId', uuid())
  }

  private async logFirstLogin(): Promise<void> {
    const firstLoginUrl = this.domainConfSvc.getApiUrl('user', 'firstLogin', '/apis/proxies/v8/login/entry')
    if (!firstLoginUrl) {
      console.warn('First login API is disabled')
      return
    }
    // login/entry records a login, so call it once per login session, not on every refresh.
    // The flag is keyed by userId and lives in localStorage, which logout / session expiry clear
    const userId = this.configSvc.userProfile?.userId
    if (userId && localStorage.getItem('loginEntryLogged') === userId) {
      return
    }
    const isFirstEverLogin = !localStorage.getItem('firsLogin')
    try {
      const res: any = await firstValueFrom(this.http.get<any>(firstLoginUrl))
      if (userId) {
        localStorage.setItem('loginEntryLogged', userId)
      }
      if (res && res.result && isFirstEverLogin) {
        this.configSvc.isNewUser = this.resolveIsNewUser(res.result)
        localStorage.setItem('firsLogin', 'true')
      }
    } catch (e) {
      // non-fatal: the greeting falls back to "Welcome Back"
      console.error('InitService: login/entry failed', e)
    }
  }
  /**
   * A first-ever login used to be signalled by login/entry omitting `last_login`. The backend
   * now always returns both timestamps and marks a first login by `first_login === last_login`.
   * The missing-`last_login` case is kept as a fallback so an older backend still works.
   * Compared as strings because the timestamps are epoch millis that may arrive as either type.
   */
  private resolveIsNewUser(result: any): boolean {
    const lastLogin = result?.last_login
    if (!lastLogin) {
      return true
    }
    const firstLogin = result?.first_login
    return !!firstLogin && String(firstLogin) === String(lastLogin)
  }

  private async fetchStartUpDetails(): Promise<any> {
    let apiResponse: any
    if (this.configSvc.instanceConfig) {
      let userPidProfile: any | null = null
      const profileUrl = this.domainConfSvc.getApiUrl('user', 'profile', '/apis/proxies/v8/api/user/v2/read')

      if (!profileUrl) {
        console.error('User profile API is disabled')
        throw new Error('Profile API disabled')
      }

      try {
        apiResponse = await this.readUserProfile(profileUrl)
        userPidProfile = _.get(apiResponse, 'result.response')
        if (userPidProfile && userPidProfile.roles && userPidProfile.roles.length > 0 &&
          this.hasRole(userPidProfile.roles)) {
          this.setTelemetrySessionId()
          this.updateTelemetryConfig()
          this.configSvc.unMappedUser = userPidProfile
          const profileV2 = _.get(userPidProfile, 'profileDetails')
          this.configSvc.userProfile = {
            country: _.get(profileV2, 'personalDetails.countryCode') || null,
            email: _.get(profileV2, 'profileDetails.officialEmail') || userPidProfile.email,
            givenName: userPidProfile.firstName,
            userId: userPidProfile.userId,
            firstName: userPidProfile.firstName,
            lastName: userPidProfile.lastName,
            rootOrgId: userPidProfile.rootOrgId,
            rootOrgName: userPidProfile.channel,
            userName: userPidProfile.userName,
            profileImage: userPidProfile.thumbnail,
            departmentName: userPidProfile.channel,
            dealerCode: null,
            isManager: false,
            profileUpdateCompletion: _.get(userPidProfile, 'profileUpdateCompletion') || 0,
            profileImageUrl: _.get(userPidProfile, 'profileDetails.profileImageUrl') || '',
            professionalDetails: _.get(userPidProfile, 'profileDetails.professionalDetails') || [],
            userRootOrg: _.get(userPidProfile, 'rootOrg') || null,
          }

          this.configSvc.userProfileV2 = {
            userId: _.get(profileV2, 'userId') || userPidProfile.userId,
            email: _.get(profileV2, 'personalDetails.officialEmail') || userPidProfile.email,
            firstName: _.get(profileV2, 'personalDetails.firstname') || userPidProfile.firstName,
            surName: _.get(profileV2, 'personalDetails.surname') || userPidProfile.lastName,
            middleName: _.get(profileV2, 'personalDetails.middlename') || '',
            departmentName: _.get(profileV2, 'employmentDetails.departmentName') || userPidProfile.channel,
            givenName: _.get(userPidProfile, 'userName'),
            userName: `${_.get(profileV2, 'personalDetails.firstname') ? _.get(profileV2, 'personalDetails.firstname') : ''}${_.get(profileV2, 'personalDetails.surname') ? _.get(profileV2, 'personalDetails.surname') : ''}`,
            profileImage: _.get(profileV2, 'photo') || userPidProfile.thumbnail,
            profileImageUrl: _.get(userPidProfile, 'profileDetails.profileImageUrl') || '',
            dealerCode: null,
            isManager: false,
            competencies: _.get(profileV2, 'competencies') || [],
            desiredCompetencies: _.get(profileV2, 'desiredCompetencies') || [],
            systemTopics: _.get(profileV2, 'systemTopics') || [],
            desiredTopics: _.get(profileV2, 'desiredTopics') || [],
            userRoles: _.get(profileV2, 'userRoles') || [],
            webPortalLang: _.get(profileV2, 'additionalProperties.webPortalLang') || '',
            profileUpdateCompletion: _.get(userPidProfile, 'profileUpdateCompletion') || 0,
          }
          if (!this.configSvc.nodebbUserProfile) {
            this.configSvc.nodebbUserProfile = {
              username: userPidProfile.userName,
              email: 'null',
            }
          }
          localStorage.setItem('login', 'true')

          // NLW 2026 certification eligibility check
          this.commonDataSvc.checkAndCacheNlw2026Eligibility(userPidProfile)
        } else {
          if (apiResponse && apiResponse.redirectUrl) {
            window.location.href = apiResponse.redirectUrl
          } else {
            window.location.href = `${this.defaultRedirectUrl}apis/reset`
          }
          this.updateTelemetryConfig()
        }
        const details = {
          group: [],
          profileDetailsStatus: !!_.get(userPidProfile, 'profileDetails.mandatoryFieldsExists'),
          roles: (userPidProfile.roles || []).map((v: { toLowerCase: () => void }) => v.toLowerCase()),
          tncStatus: !userPidProfile.promptTnC,
          isActive: !!!userPidProfile.isDeleted,
        }
        this.configSvc.hasAcceptedTnc = details.tncStatus
        this.configSvc.profileDetailsStatus = details.profileDetailsStatus
        this.configSvc.userGroups = new Set(details.group)
        this.configSvc.userRoles = new Set((details.roles || []).map((v: string) => v.toLowerCase()))
        this.configSvc.isActive = details.isActive

        // nps check (skipped entirely when the NPS survey dialog is disabled
        // in global-config -> components.dialogs.npsSurvey)
        if (this.domainConfSvc.isConfigEnabled('components.dialogs', 'enabled')
          && this.domainConfSvc.isConfigEnabled('components.dialogs', 'npsSurvey')) {
          if (localStorage.getItem('platformratingTime')) {
            const date = localStorage.getItem('platformratingTime') || ''
            const isNextDay = moment().subtract(24, 'hours').isBefore(moment(new Date(date)))
            if (isNextDay) {
              this.checkUserFeed()
            }
          } else {
            this.checkUserFeed()
          }
        }
        return details
      } catch (e) {
        this.configSvc.userProfile = null
        this.updateTelemetryConfig()
        throw new Error('Invalid user')
      }
    } else {
      return { group: [], profileDetailsStatus: true, roles: new Set(['Public']), tncStatus: true, isActive: true }
    }
  }

  // The backend fails when the read api is called twice, so the prefetch in init() and
  // fetchStartUpDetails() share one request
  private readUserProfile(profileUrl: string): Promise<any> {
    if (!this.userRead) {
      this.userRead = firstValueFrom(this.http.get<any>(profileUrl))
    }
    return this.userRead
  }

  // a failed read is left for fetchStartUpDetails() to handle, the forms then fall back
  private async prefetchUser(): Promise<any> {
    const profileUrl = this.domainConfSvc.getApiUrl('user', 'profile', '/apis/proxies/v8/api/user/v2/read')
    if (!profileUrl) {
      return null
    }
    try {
      return _.get(await this.readUserProfile(profileUrl), 'result.response') || null
    } catch (e) {
      return null
    }
  }

  // This is a replication of fetchStartUpDetails() method
  // only change is calling the read api with userID
  // since Backend api is failing if we call the read api twice
  private async fetchUserDetails(): Promise<any> {
    if (this.configSvc.unMappedUser.id) {
      let userPidProfile: any | null = null
      const profileBaseUrl = this.domainConfSvc.getApiUrl('user', 'profile', '/apis/proxies/v8/api/user/v2/read')

      if (!profileBaseUrl) {
        console.error('User profile API is disabled')
        throw new Error('Profile API disabled')
      }

      const profileByIdUrl = `${profileBaseUrl}/${this.configSvc.unMappedUser.id}`
      try {
        userPidProfile = await this.http
          .get<any>(profileByIdUrl)
          .pipe(map((res: any) => {
            return _.get(res, 'result.response')
          })).toPromise()

        if (userPidProfile && userPidProfile.roles && userPidProfile.roles.length > 0 &&
          this.hasRole(userPidProfile.roles)) {
          this.setTelemetrySessionId()
          // make the endpoint private for logged in user
          this.updateTelemetryConfig()
          this.configSvc.unMappedUser = userPidProfile
          const profileV2 = _.get(userPidProfile, 'profileDetails')
          this.configSvc.userProfile = {
            country: _.get(profileV2, 'personalDetails.countryCode') || null,
            email: _.get(profileV2, 'profileDetails.officialEmail') || userPidProfile.email,
            givenName: userPidProfile.firstName,
            userId: userPidProfile.userId,
            firstName: userPidProfile.firstName,
            lastName: userPidProfile.lastName,
            rootOrgId: userPidProfile.rootOrgId,
            rootOrgName: userPidProfile.channel,
            userName: userPidProfile.userName,
            profileImage: userPidProfile.thumbnail,
            departmentName: userPidProfile.channel,
            dealerCode: null,
            isManager: false,
            profileUpdateCompletion: _.get(userPidProfile, 'profileUpdateCompletion') || 0,
            profileImageUrl: _.get(userPidProfile, 'profileDetails.profileImageUrl') || '',
            professionalDetails: _.get(userPidProfile, 'profileDetails.professionalDetails') || [],
            userRootOrg: _.get(userPidProfile, 'rootOrg') || null,
          }
          this.configSvc.userProfileV2 = {
            userId: _.get(profileV2, 'userId') || userPidProfile.userId,
            email: _.get(profileV2, 'personalDetails.officialEmail') || userPidProfile.email,
            firstName: _.get(profileV2, 'personalDetails.firstname') || userPidProfile.firstName,
            surName: _.get(profileV2, 'personalDetails.surname') || userPidProfile.lastName,
            middleName: _.get(profileV2, 'personalDetails.middlename') || '',
            departmentName: _.get(profileV2, 'employmentDetails.departmentName') || userPidProfile.channel,
            givenName: _.get(userPidProfile, 'userName'),
            userName: `${_.get(profileV2, 'personalDetails.firstname') ? _.get(profileV2, 'personalDetails.firstname') : ''}${_.get(profileV2, 'personalDetails.surname') ? _.get(profileV2, 'personalDetails.surname') : ''}`,
            profileImage: _.get(profileV2, 'photo') || userPidProfile.thumbnail,
            dealerCode: null,
            isManager: false,
            competencies: _.get(profileV2, 'competencies') || [],
            desiredCompetencies: _.get(profileV2, 'desiredCompetencies') || [],
            systemTopics: _.get(profileV2, 'systemTopics') || [],
            desiredTopics: _.get(profileV2, 'desiredTopics') || [],
            userRoles: _.get(profileV2, 'userRoles') || [],
            webPortalLang: _.get(profileV2, 'additionalProperties.webPortalLang') || '',
            profileCompletionPercentage: _.get(profileV2, 'profileCompletionPercentage') || 0,
          }

          if (!this.configSvc.nodebbUserProfile) {
            this.configSvc.nodebbUserProfile = {
              username: userPidProfile.userName,
              email: 'null',
            }
          }
          localStorage.setItem('login', 'true')
        } else {
          window.location.href = `${this.defaultRedirectUrl}apis/reset`
          this.updateTelemetryConfig()
        }
        const details = {
          group: [],
          profileDetailsStatus: !!_.get(userPidProfile, 'profileDetails.mandatoryFieldsExists'),
          roles: (userPidProfile.roles || []).map((v: { toLowerCase: () => void }) => v.toLowerCase()),
          tncStatus: !userPidProfile.promptTnC,
          isActive: !!!userPidProfile.isDeleted,
        }
        this.configSvc.hasAcceptedTnc = details.tncStatus
        this.configSvc.profileDetailsStatus = details.profileDetailsStatus
        this.configSvc.userGroups = new Set(details.group)
        this.configSvc.userRoles = new Set((details.roles || []).map((v: string) => v.toLowerCase()))
        this.configSvc.isActive = details.isActive
        return details
      } catch (e) {
        this.configSvc.userProfile = null
        this.updateTelemetryConfig()
        throw new Error('Invalid user')
      }
    } else {
      return { group: [], profileDetailsStatus: true, roles: new Set(['Public']), tncStatus: true, isActive: true }
    }

  }

  private processAppsConfig(appsConfig: NsAppsConfig.IAppsConfig): NsAppsConfig.IAppsConfig {
    const tourGuide = appsConfig?.tourGuide
    const features: { [id: string]: NsAppsConfig.IFeature } = Object.values(
      appsConfig?.features || {},
      // tslint:disable-next-line: no-shadowed-variable
    ).reduce((map: { [id: string]: NsAppsConfig.IFeature }, feature: NsAppsConfig.IFeature) => {
      if (hasUnitPermission(feature.permission, this.configSvc.restrictedFeatures, true)) {
        map[feature.id] = feature
      }
      return map
      // tslint:disable-next-line: align
    }, {})
    const groups = appsConfig.groups
      .map((group: NsAppsConfig.IGroup) => ({
        ...group,
        featureIds: group.featureIds.filter(id => Boolean(features[id])),
      }))
      .filter(group => group.featureIds.length)
    return { features, groups, tourGuide }
  }
  private updateNavConfig() {
    if (this.configSvc.instanceConfig) {
      const background = this.configSvc.instanceConfig.backgrounds
      if (background && background.primaryNavBar) {
        this.configSvc.primaryNavBar = background.primaryNavBar
      }
      if (background && background.pageNavBar) {
        this.configSvc.pageNavBar = background.pageNavBar
      }
      if (this.configSvc.instanceConfig.primaryNavBarConfig) {
        this.configSvc.primaryNavBarConfig = this.configSvc.instanceConfig.primaryNavBarConfig
      }
    }
  }

  private updateTelemetryConfig() {
    if (this.configSvc.instanceConfig && this.configSvc.instanceConfig.telemetryConfig) {
      if (this.isAnonymousTelemetryRequired) {
        this.configSvc.instanceConfig.telemetryConfig.endpoint = this.configSvc.instanceConfig.telemetryConfig.publicEndpoint
      } else {
        this.configSvc.instanceConfig.telemetryConfig.endpoint = this.configSvc.instanceConfig.telemetryConfig.protectedEndpoint
      }
    }
  }

  private updateAppIndexMeta() {
    if (this.configSvc.instanceConfig) {
      if (this.configSvc.instanceConfig.details && this.configSvc.instanceConfig.details.appName) {
        document.title = this.configSvc.instanceConfig.details.appName
      }
      try {
        if (this.configSvc.instanceConfig.indexHtmlMeta.description) {
          const manifestElem = document.getElementById('id-app-description')
          if (manifestElem) {
            // tslint:disable-next-line: semicolon // tslint:disable-next-line: whitespace
            ; (manifestElem as HTMLMetaElement).setAttribute(
              'content',
              this.configSvc.instanceConfig.indexHtmlMeta.description,
            )
          }
        }
        if (this.configSvc.instanceConfig.indexHtmlMeta.webmanifest) {
          const manifestElem = document.getElementById('id-app-webmanifest')
          if (manifestElem) {
            // tslint:disable-next-line: semicolon // tslint:disable-next-line: whitespace
            ; (manifestElem as HTMLLinkElement).setAttribute(
              'href',
              this.configSvc.instanceConfig.indexHtmlMeta.webmanifest,
            )
          }
        }
        if (this.configSvc.instanceConfig.indexHtmlMeta.pngIcon) {
          const pngIconElem = document.getElementById('id-app-fav-icon')
          if (pngIconElem) {
            // tslint:disable-next-line: semicolon // tslint:disable-next-line: whitespace
            ; (pngIconElem as HTMLLinkElement).href = this.configSvc.instanceConfig.indexHtmlMeta.pngIcon
          }
        }
        if (this.configSvc.instanceConfig.indexHtmlMeta.xIcon) {
          const xIconElem = document.getElementById('id-app-x-icon')
          if (xIconElem) {
            // tslint:disable-next-line: semicolon // tslint:disable-next-line: whitespace
            ; (xIconElem as HTMLLinkElement).href = this.configSvc.instanceConfig.indexHtmlMeta.xIcon
          }
        }
      } catch (error) {
        this.logger.error('Error updating index html meta >', error)
      }
    }
  }
  hasRole(role: string[]): boolean {
    let returnValue = false
    const rolesForCBP = environment.portalRoles
    role.forEach(v => {
      if ((rolesForCBP).includes(v)) {
        returnValue = true
      }
    })
    return returnValue
  }

  // for NPS user feed check
  private checkUserFeed() {
    // Check if the feed API is enabled
    if (!this.domainConfSvc.isApiEnabled('user', 'feedStatus')) {
      console.warn('Feed status API is disabled')
      return
    }

    const feedId: any = []
    // Pass only the user ID to getFeedStatus - the service constructs the full URL
    this.npsSvc.getFeedStatus(this.configSvc.unMappedUser.id).subscribe((res: any) => {
      if (res.result.response.userFeed && res.result.response.userFeed.length > 0) {
        const feed = res.result.response.userFeed
        feed.forEach((item: any) => {
          if (item.category === 'NPS' && item && item.data && item.data.actionData && item.data.actionData.formId) {
            feedId.push(item.id)
            const currentTime = moment()
            localStorage.platformratingTime = currentTime
            localStorage.setItem('ratingformID', JSON.stringify(item.data.actionData.formId))
            localStorage.setItem('ratingfeedID', JSON.stringify(feedId))
          } else if (item.category === 'NPS2' && item && item.data && item.data.actionData && item.data.actionData.formId) {
            feedId.push(item.id)
            const currentTime = moment()
            localStorage.platformratingTime = currentTime
            localStorage.setItem('ratingformID', JSON.stringify(item.data.actionData.formId))
            localStorage.setItem('ratingfeedID', JSON.stringify(feedId))
          }
        })
      }
    })
    const checkSurvey = localStorage.getItem('surveyPopup')
    if (checkSurvey && checkSurvey === 'false') {
      localStorage.setItem('surveyPopup', 'false')
    } else {
      localStorage.setItem('surveyPopup', 'true')
    }
  }

  // get default url

  private get defaultRedirectUrl(): string {
    try {
      const baseUrl = document.baseURI
      return baseUrl || location.origin
    } catch (error) {
      return location.origin
    }
  }

  async netCoreUserLoginSetup() {
    /* tslint:disable */
    localStorage.setItem('netCoreUserSetup', 'true')
    console.log('this.configSvc.unMappedUser', this.configSvc.unMappedUser)
    let userEnrollmentCount: any = await localStorage.getItem('userEnrollmentCount')
    if (userEnrollmentCount) {
      userEnrollmentCount = JSON.parse(userEnrollmentCount)
    }
    /* tslint:disable */
    console.log('userEnrollmentCount', userEnrollmentCount)
    /* tslint:enable */
    const userInfoPayload: any = {}
    userInfoPayload['TOTAL_EXPERIENCE'] = ''
    if (this.configSvc && this.configSvc.unMappedUser && this.configSvc.unMappedUser.identifier) {
      userInfoPayload['pk^userid'] = this.configSvc.unMappedUser.identifier.trim().toLowerCase()
    }
    if (this.configSvc && this.configSvc.unMappedUser
      && this.configSvc.unMappedUser.profileDetails
      && this.configSvc.unMappedUser.profileDetails.personalDetails
    ) {
      if (this.configSvc.unMappedUser.profileDetails.personalDetails.firstname) {
        userInfoPayload['FULL_NAME'] = this.toTitleCase(this.configSvc.unMappedUser.profileDetails.personalDetails.firstname.trim())
      }

      if (this.configSvc.unMappedUser.profileDetails.personalDetails.domicileMedium) {
        userInfoPayload['MOTHER_TONGUE'] = this.toTitleCase(this.configSvc.unMappedUser.profileDetails.personalDetails.domicileMedium.trim())
      }

      if (this.configSvc.unMappedUser.profileDetails.personalDetails.primaryEmail) {
        userInfoPayload['email'] = this.configSvc.unMappedUser.profileDetails.personalDetails.primaryEmail.trim()
      }
      if (this.configSvc.unMappedUser.profileDetails.personalDetails.mobile) {
        userInfoPayload['mobile'] = this.configSvc.unMappedUser.profileDetails.personalDetails.mobile
      }
    }
    if (this.configSvc && this.configSvc.unMappedUser
      && this.configSvc.unMappedUser.profileDetails
    ) {
      if (this.configSvc.unMappedUser.profileDetails.profileStatus) {
        userInfoPayload['PROFILE_STATUS'] = this.configSvc.unMappedUser.profileDetails.profileStatus.trim()
      }
    }

    if (this.configSvc && this.configSvc.unMappedUser
      && this.configSvc.unMappedUser.profileDetails
      && this.configSvc.unMappedUser.profileDetails.professionalDetails
      && this.configSvc.unMappedUser.profileDetails.professionalDetails[0]
    ) {
      if (this.configSvc.unMappedUser.profileDetails.professionalDetails[0].designation) {
        userInfoPayload['PROFILE_DESIGNATION'] = this.toTitleCase(this.configSvc.unMappedUser.profileDetails.professionalDetails[0].designation.trim())
      }
      if (this.configSvc.unMappedUser.profileDetails && this.configSvc.unMappedUser.profileDetails.employmentDetails && this.configSvc.unMappedUser.profileDetails.employmentDetails.departmentName) {
        userInfoPayload['ORGANISATION'] = this.toTitleCase(this.configSvc.unMappedUser.profileDetails.employmentDetails.departmentName.trim())
      }
      if (this.configSvc.unMappedUser.profileDetails.professionalDetails[0].group) {
        userInfoPayload['PROFILE_GROUP'] = this.toTitleCase(this.configSvc.unMappedUser.profileDetails.professionalDetails[0].group.trim())
      }
    }
    /* tslint:disable */
    console.log('userInfoPayload', userInfoPayload)
    if (this.configSvc.netcoreConfig && this.configSvc.netcoreConfig.netcoreWebConfig
      && this.configSvc.netcoreConfig.netcoreWebConfig.isActive) {
      this.netCoreService.netCoreUserLoginSetup(userInfoPayload)
    }

    if (this.configSvc.netcoreConfig && this.configSvc.netcoreConfig.netcoreWebConfig
      && this.configSvc.netcoreConfig.netcoreWebConfig.isActive
      && this.configSvc.netcoreConfig.netcoreWebConfig.events
      && this.configSvc.netcoreConfig.netcoreWebConfig.events.user_signin
      && this.configSvc.netcoreConfig.netcoreWebConfig.events.user_signin.isActive
    ) {
      this.netCoreService.trackEvent('user_signin', this.configSvc.unMappedUser.identifier.trim().toLowerCase())
    }
  }

  toTitleCase(str: string): string {
    return str
      .toLowerCase()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

}
