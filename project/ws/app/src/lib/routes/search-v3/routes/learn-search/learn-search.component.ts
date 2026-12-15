import {
  Component,
  OnInit,
  OnDestroy,
  Input,
  OnChanges,
  SimpleChanges,
  Output,
  EventEmitter,
  signal,
} from '@angular/core'
import { GbSearchService } from '../../services/gb-search.service'
import {
  ConfigurationsService,
  EventService,
  IndexedDbService,
  MultilingualTranslationsService,
  SearchJourneyService,
  UtilityService,
  ValueService,
} from '@sunbird-cb/utils-v2'
import { ActivatedRoute, Router } from '@angular/router'
// tslint:disable-next-line
import _ from 'lodash'
import { TranslateService } from '@ngx-translate/core'
import { takeUntil } from 'rxjs/operators'
import {
  FacetType,
  PageChangeEmitter,
  SearchCategory,
  SearchCommunitiesRequest,
  SearchConstantLocalStorage,
  SearchEventfacet,
  SearchEventFields,
  SearchJourneySection,
  SearchPeoplesRequest,
  SearchV4Request,
  SortType,
  SearchResourceFacets,
  SearchResourceMimeType,
  SearchExternalRequest
} from '../../models/search-v3.model'
import { forkJoin, Observable, Subject } from 'rxjs'
import {
  NsContent,
  // WidgetUserService,
} from '@sunbird-cb/collection'
import { environment } from '../../../../../../../../../src/environments/environment'
import { NetworkV2Service } from '../../../network-v2/services/network-v2.service'
import moment from 'moment'
import { ContentDictionaryService, EnrolementDictionaryService } from '@sunbird-cb/consumption'

// Matches the `seeAllResult`/`isCategoryActive` section keys used throughout this component's template.
export enum SearchResultCardCategory {
  Courses = 'courses',
  Events = 'events',
  Peoples = 'peoples',
  Communities = 'communities',
  Resources = 'resources',
  ExternalContents = 'external-contents',
}

const SEARCH_RESULT_CARD_SUBTYPE = 'search-result-card'

const SEARCH_RESULT_CARD_SECTION: { [key in SearchResultCardCategory]: string } = {
  [SearchResultCardCategory.Courses]: 'content',
  [SearchResultCardCategory.Events]: 'events',
  [SearchResultCardCategory.Peoples]: 'people',
  [SearchResultCardCategory.Communities]: 'communities',
  [SearchResultCardCategory.Resources]: 'resources',
  [SearchResultCardCategory.ExternalContents]: 'external-content',
}

const ZERO_RESULT_CATEGORY_LABELS: { [key in SearchResultCardCategory]: string } = {
  [SearchResultCardCategory.Courses]: 'Courses',
  [SearchResultCardCategory.Events]: 'Events',
  [SearchResultCardCategory.Peoples]: 'People',
  [SearchResultCardCategory.Communities]: 'Communities',
  [SearchResultCardCategory.Resources]: 'Amrit Gyaan Kosh',
  [SearchResultCardCategory.ExternalContents]: 'Marketplace',
}

@Component({
  selector: 'ws-app-learn-search',
  templateUrl: './learn-search.component.html',
  styleUrls: ['./learn-search.component.scss'],
  standalone: false
})
export class LearnSearchComponent implements OnInit, OnChanges, OnDestroy {
  @Input() searchQuery!: { query: string; nlp: string; searchCategory: string }
  // Full category list parsed by GlobalSearchComponent from the (possibly comma-separated)
  // `category` query param. searchQuery.searchCategory only ever carries the first entry, so
  // this is what drives the Phase 2 multi-category branch below.
  @Input() searchCategories: string[] = [];
  @Input() userValue = '';
  @Input() paramFilters: any = [];
  @Input() filtersPanel!: string
  @Output() queryParamChange = new EventEmitter<any>();

  // searchResults: any = [];
  defaultThumbnail = '';
  sideNavBarOpened = true;
  private defaultSideNavBarOpenedSubscription: any
  private destroy$ = new Subject<void>();

  public screenSizeIsLtMedium = false;
  isLtMedium$ = this.valueSvc.isLtMedium$;
  statedata:
    | {
      param: any
      path: any
    }
    | undefined
  // resultFacets: any = [];
  // facetsData: any = [];
  veifiedKarmayogi = false;
  noResultMessage = '';
  recommendedUsers: any
  seeAllResult = '';
  allResultsDepartmentName = new Set<string>();

  courseSearchTotalCount = 0;
  eventSearchTotalCount = 0;
  peopleSearchTotalCount = 0;
  communitiesSearchTotalCount = 0;
  resourcesSearchTotalCount = 0;
  externalSearchTotalCount = 0;
  // Labels of the searched categories that returned no results; rendered as one clubbed message.
  zeroResultCategories: string[] = [];
  // Number of categories actually searched in the multi-section layout.
  searchedCategoriesCount = 0;

  get categoryCounts(): { [key: string]: number } {
    if (this.searchContentLoader || this.searchPeopleLoader) {
      return {}
    }
    return {
      courses: this.courseSearchTotalCount,
      events: this.eventSearchTotalCount,
      peoples: this.peopleSearchTotalCount,
      communities: this.communitiesSearchTotalCount,
      resources: this.resourcesSearchTotalCount,
      'external-contents': this.externalSearchTotalCount,
    }
  }

  courseSearchResults: any[] = [];
  eventsSearchResults: any[] = [];
  peoplesSearchResults: any[] = [];
  resourcesSearchResults: any[] = [];
  communitiesSearchResults: any[] = [];
  externalSearchResults: any[] = [];

  searchRequestCourse = new SearchV4Request([]);
  searchRequestEvents = new SearchV4Request([]);
  searchRequestPeoples = new SearchPeoplesRequest();
  searchRequestResources = new SearchV4Request([]);
  searchRequestCommunities = new SearchCommunitiesRequest([]);
  searchRequestExternal = new SearchExternalRequest([]);
  searchContentLoader = true;

  initialPaginationSize = 10;
  initialPaginationSizeOptions = [10, 20, 50, 100];
  initialPaginationPage = 1;
  commonPageResultSize = 3;

  coursesFacets = [];
  eventsFacets = [];
  communitiesFacets = [];
  peoplesFacets = [];
  resourcesFacets = [];
  externalFacets = [];

  combinedFacets: any[] = [];
  compentencyKey!: NsContent.ICompentencyKeys
  enrollmentDetails: any = [];
  cbpPlanList: any = [];
  unenrolledCourses: any = [];
  igotSpecializationPrograms: any = []

  competencyAreaNameKey!: string
  competencyThemeKey!: string
  competencySubThemeKey!: string

  currentUserDept = '';
  connectionRequestsSent!: any
  queryParams: any
  typesOfEventsFilters: any
  competencyFactet: any = [];
  searchSortFilter = '';
  searchPeopleLoader = false;
  filtersChipFromLearn: string[] = [];
  shouldReturnFromHere = false
  isExploreContentTab = false;
  applySelectedFilters: any = []
  compentencyKeyExist = false
  isGlobalSearch = signal(false)
  showREsultsCorrection = signal(false)
  readonly resultCardCategory = SearchResultCardCategory
  constructor(
    private searchV3Service: GbSearchService,
    private configSvc: ConfigurationsService,
    private events: EventService,
    private activated: ActivatedRoute,
    private valueSvc: ValueService,
    private translate: TranslateService,
    private router: Router,
    private langtranslations: MultilingualTranslationsService,
    // private userService: WidgetUserService,
    private networkV2Service: NetworkV2Service,
    private indexedDbService: IndexedDbService,
    private utilitySvc: UtilityService,
    private contentDictionarySvc: ContentDictionaryService,
    private enrolementDictionarySvc: EnrolementDictionaryService,
    private searchJourneySvc: SearchJourneyService,

  ) {
    if (localStorage.getItem('websiteLanguage')) {
      this.translate.setDefaultLang('en')
      const lang = localStorage.getItem('websiteLanguage')!
      this.translate.use(lang)
    }

    this.compentencyKey =
      this.configSvc.compentency[environment.compentencyVersionKey]
    this.competencyAreaNameKey = `${this.compentencyKey.vKey}.${this.compentencyKey.vCompetencyArea}`
    this.competencyThemeKey = `${this.compentencyKey.vKey}.${this.compentencyKey.vCompetencyTheme}`
    this.competencySubThemeKey = `${this.compentencyKey.vKey}.${this.compentencyKey.vCompetencySubTheme}`

    this.checkIfExploreContentTab()
  }

  ngOnInit() {
    this.setIsGlobalSearch()
    if (
      this.configSvc.userProfile &&
      this.configSvc.userProfile.departmentName
    ) {
      this.currentUserDept = this.configSvc.userProfile.departmentName
    }
    this.statedata = {
      param: this.searchQuery?.nlp
        ? this.searchQuery?.nlp
        : this.searchQuery.query,
      path: 'Search',
    }
    const instanceConfig = this.configSvc.instanceConfig
    this.defaultSideNavBarOpenedSubscription = this.isLtMedium$.subscribe(
      (isLtMedium) => {
        this.sideNavBarOpened = !isLtMedium
        this.screenSizeIsLtMedium = isLtMedium
      }
    )

    if (instanceConfig) {
      this.defaultThumbnail = instanceConfig.logos.defaultContent || ''
    }

    this.updateNoResultMessage(this.statedata.param)
    this.checkCourseEnrollmentAndCbpPlan()

    this.getFetchIgotSpecializationPrograms()
    // this.fetchCbpPlan()
    localStorage.removeItem(SearchConstantLocalStorage.SortType)
  }

  setIsGlobalSearch() {
    const isExploreContentTab = this.router.parseUrl(this.router.url).queryParams['tab'] === 'explore-content'
    this.isGlobalSearch.set(this.router.url.includes('app/globalsearch') && !isExploreContentTab)
  }

  setResultsCorrection() {
    this.showREsultsCorrection.set(this.searchQuery?.query?.toLowerCase() !== this.searchQuery?.nlp?.toLowerCase())
  }
  async loadEnrollmentDetailsFromCache() {
    try {
      const cachedData = await this.indexedDbService.getEnrollmentDetails()
      if (cachedData) {
        this.enrollmentDetails = cachedData
      }
    } catch (error) {
      console.error('Failed to load enrollmentDetails from IndexedDB:', error)
    }
  }

  async ngOnChanges(changes: SimpleChanges) {
    this.setResultsCorrection()
    if (
      this.configSvc.unMappedUser &&
      this.configSvc.unMappedUser.profileDetails
    ) {
      this.veifiedKarmayogi =
        this.configSvc.unMappedUser.profileDetails.profileStatus === 'VERIFIED'
    }
    if (changes['paramFilters'] && changes['paramFilters'].currentValue && changes['paramFilters'].currentValue.length) {
      this.searchContentLoader = true
      this.resetPagination()
      this.searchRequestCourse.request.filters.courseCategory = changes['paramFilters'].currentValue[0].subType
      this.seeAllResult = SearchCategory.Courses
      this.eventSearchTotalCount = 0
      this.peopleSearchTotalCount = 0
      this.communitiesSearchTotalCount = 0
      this.searchRequestCourse.request.limit = this.initialPaginationSize
      this.searchRequestCourse.request.sort_by.createdOn = 'desc'
      await this.searchCourses()
      this.sideNavBarOpened = false
      this.searchContentLoader = false
      this.filtersChipFromLearn = changes['paramFilters'].currentValue[0].subType
      return
    } else {

      this.filtersChipFromLearn = []
      this.sideNavBarOpened = true
      this.searchRequestCourse.request.filters.courseCategory = []
    }

    const searchCategoriesChanged = !!changes['searchCategories'] &&
      (changes['searchCategories'].currentValue || []).join(',') !==
      (changes['searchCategories'].previousValue || []).join(',')

    if (
      (changes.searchQuery &&
        changes.searchQuery.currentValue?.query !==
        changes.searchQuery.previousValue?.query) ||
      changes.searchQuery.currentValue?.searchCategory !==
      changes.searchQuery.previousValue?.searchCategory ||
      searchCategoriesChanged
    ) {
      this.searchContentLoader = true
      this.resetPagination()
      if (!this.isExploreContentTab) {
        this.resetAllSearchParams()
      }
      this.statedata = {
        param: this.searchQuery?.nlp
          ? this.searchQuery?.nlp
          : this.searchQuery.query,
        path: 'Search',
      }

      if (this.isMultiCategorySearch) {
        // Phase 2: only the pills selected in Search V4 - reuses the existing "no category"
        // multi-section layout below (seeAllResult stays '' from resetAllSearchParams), just
        // restricted to the selected categories instead of every enabled one.
        await this.searchEnabledCategories(this.searchCategories)
      } else if (changes.searchQuery.currentValue?.searchCategory) {
        const category = changes.searchQuery.currentValue?.searchCategory || ''
        this.seeAllResults(category)
      } else {
        await this.searchEnabledCategories()
      }

      this.updateNoResultMessage(this.statedata.param)

      if (changes.filtersPanel && changes.filtersPanel.currentValue === 'show') {
        this.sideNavBarOpened = true
        this.filtersChipFromLearn = []
      }
    }
  }

  getName(userDetails: any) {
    return userDetails.firstName
      ? userDetails.firstName
      : userDetails.firstname
  }

  applyTelemetry(event: any, index: number, category: SearchResultCardCategory) {
    this.raiseTelemetry(event, index, category)
  }

  raiseTelemetry(content: any, i: number, category: SearchResultCardCategory) {
    if (!content) {
      return
    }
    if (!this.isGlobalSearch()) {
      this.searchJourneySvc.setClickedContent(content.identifier || content.contentId || '')
      this.events.raiseInteractTelemetry(
        {
          type: 'click',
          subType: `card-learnSearch`,
          id: `search-card-${i + 1}`,
          pageid: `/app/globalsearch`,
        },
        {
          id: content.identifier || '',
          type: content.contentType,
          rollup: {},
          ver: content.version ? `${content.version}` : '',
        },
        {},
        [this.searchJourneySvc.getCdata()]
      )
      return
    }

    const actualQuery = this.searchQuery?.query || ''
    const correctedQuery = this.searchQuery?.nlp || ''
    const isCorrected = !!(correctedQuery && correctedQuery !== actualQuery)

    // Forces context.env to 'Search' for this interact call - raiseInteractTelemetry's own
    // pageContext argument is only honored for edata.pageid, not for env (see TelemetryService's
    // addInteractListener, which reads env from utilitySvc.routeData rather than the per-call
    // pageContext override). Safe to mutate: the next real navigation always resets it.
    this.utilitySvc.setRouteData([{ module: 'Search', pageId: 'app/globalsearch' }])
    this.searchJourneySvc.setClickedContent(content.identifier || content.contentId || '')
    this.events.raiseInteractTelemetry(
      {
        type: 'click',
        subType: SEARCH_RESULT_CARD_SUBTYPE,
        id: content.identifier || '',
        extra: {
          section: SEARCH_RESULT_CARD_SECTION[category],
          position: i + 1,
        },
      },
      {
        id: correctedQuery || actualQuery,
        type: isCorrected ? 'search-query-corrected' : 'search-query-not-corrected',
        rollup: { l1: actualQuery },
      },
      { module: 'Search' },
      [this.searchJourneySvc.getCdata()]
    )
  }

  ngOnDestroy() {
    if (this.defaultSideNavBarOpenedSubscription) {
      this.defaultSideNavBarOpenedSubscription.unsubscribe()
    }

    this.destroy$.next()
    this.destroy$.complete()

    localStorage.removeItem(SearchConstantLocalStorage.SortType)
  }

  translateLabels(label: string, type: any) {
    return this.langtranslations.translateLabel(label, type, '')
  }

  updateNoResultMessage(searchTerm: string) {
    this.translate
      .get('learnsearch.noResultFound', { searchTerm })
      .subscribe((translatedText: string) => {
        this.noResultMessage = translatedText
      })
  }

  navigateTo(route: string) {
    this.router.navigate([route])
  }

  connectionUpdatePeopleCard(event: any) {
    if (event === 'connection-updated') {
      this.getAllConnectionRequests()
    }
  }

  // Converts "2026-04-04 19:13:29.113000+0000" (or an epoch value) to epoch milliseconds
  toEpochMs(value: any): number {
    if (!value) {
      return 0
    }
    if (typeof value === 'number') {
      return value
    }
    const iso = String(value)
      .trim()
      .replace(' ', 'T')
      .replace(/(\.\d{3})\d*/, '$1')
      .replace(/([+-]\d{2})(\d{2})$/, '$1:$2')
    return new Date(iso).getTime()
  }

  async searchCourses() {
    if (this.searchRequestCourse && this.searchRequestCourse['request'] && Object.keys(this.searchRequestCourse['request']['filters'])) {
      if (this.searchRequestCourse['request']['filters']['courseCategory']?.length === 0) {
        this.searchRequestCourse['request']['filters']['courseCategory'] = {
          "!=": ["pre enrolment assessment", "comprehensive assessment",
            "Baseline Assessment",
            "Endline Assessment"]
        }
      }
      if (this.searchRequestCourse['request']['facets'] && this.searchRequestCourse['request']['facets'].length) {
        this.searchRequestCourse['request']['facets'] = _.uniq(this.searchRequestCourse['request']['facets'])
      }

    }
    this.searchRequestCourse.request.query = this.statedata?.param

    const result = await this.searchV3Service.searchCoursesv5(this.searchRequestCourse, SearchJourneySection.Content)

    let enrichedContent: any[] = []
    if (result.result && result.result.content && Array.isArray(result.result.content)) {
      const formContextList: any[] = []
      const formRefMap: Record<string, any> = {}
      const identifiers: string[] = result.result.content
        .map((c: any) => c.identifier)
        .filter(Boolean)
      enrichedContent = identifiers.length
        ? (await forkJoin(identifiers.map((id: string) => this.contentDictionarySvc.getContent(id))).toPromise() as any[]).filter(Boolean)
        : []
      const enrollmentDetailsFromDB = this.enrollmentDetails
      if (enrollmentDetailsFromDB) {
        for (const content of enrichedContent) {
          const enrollmentDetails = enrollmentDetailsFromDB[content.identifier]
          if (content?.completionSurveyLink && content?.identifier && enrollmentDetails &&
            (Number(enrollmentDetails?.completionPercentage) === 100 ||
              (_.isNil(enrollmentDetails?.completionPercentage) && Number(enrollmentDetails?.status) === 2))
            && this.toEpochMs(enrollmentDetails?.completedOn) >= Number(this.configSvc.instanceConfig?.completionSurvey?.startDate)) {
            const sID = content.completionSurveyLink.split('surveys/')
            const formId = sID[1]

            if (formId) {
              formContextList.push({
                formId,
                contextId: content.identifier,
              })
              formRefMap[content.identifier] = content
            }
          }
        }
      }
      if (formContextList.length) {
        const formBody = {
          userId: _.get(this.configSvc, 'userProfile.userId'),
          formContextList
        }
        const surveyLInksStatus = await this.searchV3Service.getApplicationsById(formBody).toPromise()
        const statusList = _.get(surveyLInksStatus, 'result.response', [])
        for (const status of statusList) {
          const course = formRefMap[status.contextId]
          if (course) {
            course['surveyCompletionStatus'] = status.submitted
          }
        }
      }
    }
    if (result.result && result.result.content) {
      this.courseSearchResults = enrichedContent
      this.courseSearchTotalCount = result.result?.count
      this.coursesFacets = result.result?.facets || []

      this.combinedFacets = []
      this.combinedFacets = [...this.combinedFacets, (result.result?.facets || [])]
    } else {
      this.courseSearchResults = []
      this.courseSearchTotalCount = 0
      this.coursesFacets = result.result?.facets || []
    }
  }

  async searchEvents() {
    // this.searchRequestEvents.request.sort_by.startDate = 'desc';
    this.searchRequestEvents.request.filters.contentType = 'Event'
    this.searchRequestEvents.request.filters.category = 'Event'
    this.searchRequestEvents.request.fields = SearchEventFields
    this.searchRequestEvents.request.facets = [
      ...SearchEventfacet,
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey,
    ]

    delete this.searchRequestEvents.request.filters?.courseCategory
    delete this.searchRequestEvents.request.sort_by?.createdOn

    this.searchRequestEvents.request.query = this.statedata?.param || ''
    // this.searchRequestEvents['request']['offset'] = 0
    const result = await this.searchV3Service.searchCoursesv4(
      this.searchRequestEvents,
      SearchJourneySection.Events
    )
    if (result.result && result.result?.Event) {
      this.eventsSearchResults = result.result?.Event || []
      this.eventSearchTotalCount = result.result?.count
      this.eventsFacets = result.result?.facets
      this.combinedFacets = []
      this.combinedFacets = [...this.combinedFacets, (result.result?.facets || [])]

    } else {
      this.eventsSearchResults = []
      this.eventSearchTotalCount = 0
    }
  }

  async searchPeople() {
    this.searchPeopleLoader = true

    this.searchRequestPeoples.query = this.statedata?.param || ''
    const result = await this.searchV3Service.searchConnections(
      this.searchRequestPeoples,
      SearchJourneySection.People
    )

    if (result && result.result && result.result?.response?.content) {
      this.peoplesSearchResults = result.result?.response?.content || []
      this.peopleSearchTotalCount = result.result?.response?.count
      this.peoplesFacets = result.result?.response.facets || []

      this.combinedFacets = []
      this.combinedFacets = [...this.combinedFacets, (result.result?.response.facets || [])]
      // this.getAllConnectionRequests()
    } else {
      this.peoplesSearchResults = []
      this.peopleSearchTotalCount = 0
      this.peoplesFacets = []
    }
    this.searchPeopleLoader = false
  }

  async searchResources() {
    this.searchRequestResources.request.filters.contentType = 'Resource'
    this.searchRequestResources.request.facets = SearchResourceFacets
    this.searchRequestResources.request.filters.mimeType = SearchResourceMimeType
    this.searchRequestResources.request.exists = [FacetType.sectorNames_v1, FacetType.resourceCategory],
      this.searchRequestResources.request.fields = [],

      delete this.searchRequestEvents.request.filters?.courseCategory
    this.searchRequestResources.request.query = this.statedata?.param || ''
    const result = await this.searchV3Service.searchResource(
      this.searchRequestResources,
      SearchJourneySection.AmritGyanKosh
    )
    if (result && result.result && result.result?.content) {
      this.resourcesSearchResults = result.result?.content || []
      this.resourcesSearchTotalCount = result.result?.count
      this.resourcesFacets = result.result?.facets || []
      this.combinedFacets = []
      this.combinedFacets = [...this.combinedFacets, (result.result?.facets || [])]
    } else {
      this.resourcesSearchResults = []
      this.resourcesSearchTotalCount = 0
      this.resourcesFacets = []
    }
  }

  async searchcommunities() {
    if (this.statedata?.param) {
      this.searchRequestCommunities.searchString = this.statedata?.param || ''
    }

    const result = await this.searchV3Service
      .searchCommunity(this.searchRequestCommunities, SearchJourneySection.Communities)
      .catch(() => {
        return {
          result: { search_results: { data: [], totalCount: 0, facets: {} } },
        }
      })

    if (
      result.result &&
      result.result?.search_results?.data &&
      result.result?.search_results?.data.length
    ) {
      this.communitiesSearchResults = result.result?.search_results?.data || []
      this.communitiesSearchTotalCount =
        result.result?.search_results?.totalCount
      this.communitiesFacets = this.processCommunityFacets(
        result.result?.search_results?.facets
      )
      this.combinedFacets = []
      this.combinedFacets = [...this.combinedFacets, (this.communitiesFacets || [])]

    } else {
      this.communitiesSearchResults = []
      this.communitiesSearchTotalCount = 0
    }
  }

  async searchExternalContents() {
    this.searchRequestExternal.searchString = this.statedata?.param || ''
    const result = await this.searchV3Service
      .searchExternalContent(this.searchRequestExternal, SearchJourneySection.Marketplace)
      .catch(() => {
        return {
          data: [], totalCount: 0, facets: {},
        }
      })

    if (
      result.data &&
      result?.data.length
    ) {
      this.externalSearchResults = result?.data || []
      this.externalSearchTotalCount = result?.totalCount
      this.externalFacets = this.processCommunityFacets(
        result?.facets
      )
      this.combinedFacets = []
      this.combinedFacets = [...this.combinedFacets, (this.externalFacets || [])]
    } else {
      this.externalSearchResults = []
      this.externalSearchTotalCount = 0
      this.externalFacets = []
    }
  }

  async getCompetencyHierichy(filterFlag?: any) {
    const competency = ['Behavioural', 'Functional', 'Domain']
    let competencyFactet: any = []
    let competencyThemeFacet: any = []
    let competencySubThemeFacet: any = []
    let result: any
    for (const element of competency) {
      if (this.seeAllResult === SearchCategory.Courses) {
        if (filterFlag) {
          this.searchRequestCourse.request.query = this.statedata?.param
          this.searchRequestCourse.request.filters[this.competencyAreaNameKey] =
            element
          result = await this.searchV3Service.searchCoursesv4(
            this.searchRequestCourse
          )
        } else {
          const searchRequestCourse = new SearchV4Request([
            this.competencyAreaNameKey,
            this.competencyThemeKey,
            this.competencySubThemeKey,
          ])
          searchRequestCourse.request.query = this.statedata?.param
          searchRequestCourse.request.filters[this.competencyAreaNameKey] =
            element
          result = await this.searchV3Service.searchCoursesv4(
            searchRequestCourse
          )
        }
        competencyThemeFacet = result.result?.facets.find(
          (facet: any) => facet.name === this.competencyThemeKey
        )
        competencySubThemeFacet = result.result?.facets.find(
          (facet: any) => facet.name === this.competencySubThemeKey
        )
      } else if (this.seeAllResult === SearchCategory.Events) {
        const searchRequestEvents = new SearchV4Request([
          this.competencyAreaNameKey,
          this.competencyThemeKey,
          this.competencySubThemeKey,
        ])
        searchRequestEvents.request.query = this.statedata?.param
        searchRequestEvents.request.filters[this.competencyAreaNameKey] =
          element
        result = await this.searchV3Service.searchCoursesv4(
          searchRequestEvents
        )
        competencyThemeFacet = result.result?.facets.find(
          (facet: any) => facet.name === this.competencyThemeKey
        )
        competencySubThemeFacet = result.result?.facets.find(
          (facet: any) => facet.name === this.competencySubThemeKey
        )
      } else if (this.seeAllResult === SearchCategory.Communities) {
        const searchRequestCommunity = new SearchCommunitiesRequest([
          this.competencyAreaNameKey,
          this.competencyThemeKey,
          this.competencySubThemeKey,
        ])
        searchRequestCommunity.searchString = this.statedata?.param
        searchRequestCommunity.filterCriteriaMap[this.competencyAreaNameKey] =
          element
        result = await this.searchV3Service.searchCommunity(
          searchRequestCommunity
        )
        competencyThemeFacet = result.result?.search_results?.facets[
          this.competencyThemeKey
        ].length
          ? {
            values:
              result.result?.search_results?.facets[this.competencyThemeKey],
          }
          : { values: [] }
        competencySubThemeFacet = result.result?.search_results?.facets[
          this.competencySubThemeKey
        ].length
          ? {
            values:
              result.result?.search_results?.facets[
              this.competencySubThemeKey
              ],
          }
          : { values: [] }
      } else if (this.seeAllResult === SearchCategory.CaseStudy) {
        const searchRequestCourse = new SearchV4Request([
          this.competencyAreaNameKey,
          this.competencyThemeKey,
          this.competencySubThemeKey,
        ])
        searchRequestCourse.request.query = this.statedata?.param
        searchRequestCourse.request.filters[this.competencyAreaNameKey] =
          [element]
        searchRequestCourse.request.filters.courseCategory = ['Case Study']
        result = await this.searchV3Service.searchCoursesv4(
          searchRequestCourse
        )
        competencyThemeFacet = result.result?.facets.find(
          (facet: any) => facet.name === this.competencyThemeKey
        )
        competencySubThemeFacet = result.result?.facets.find(
          (facet: any) => facet.name === this.competencySubThemeKey
        )
      }

      const competencyThemeName = competencyThemeFacet
        ? competencyThemeFacet.values.map((value: any) => ({
          name: value?.name || value?.value,
          count: value.count,
          isChecked: false,
        }))
        : []
      const competencySubThemeName = competencySubThemeFacet
        ? competencySubThemeFacet.values.map((value: any) => ({
          name: value?.name || value?.value,
          count: value.count,
          isChecked: false,
        }))
        : []

      if (competencyThemeName.length || competencySubThemeName.length) {
        competencyFactet.push({
          [this.competencyAreaNameKey]: {
            name: element,
            count: this.seeAllResult === SearchCategory.Communities ? _.get(result, 'result.search_results.totalCount', 0) : _.get(result, 'result.count', 0),
            isChecked: false,
          },
          [this.competencyThemeKey]: competencyThemeName,
          [this.competencySubThemeKey]: competencySubThemeName,
        })
      }
    }
    this.competencyFactet = competencyFactet
  }

  processCommunityFacets(facets: Record<string, any[]>): any {
    return Object.keys(facets).map((key) => ({
      name: key,
      values: facets[key].map(({ value, count }) => ({ name: value, count })),
    }))
  }

  async applySearchFilter(selectedFilters: { [key: string]: any }) {
    this.searchJourneySvc.startJourney()
    if (Object.keys(selectedFilters).length === 1) {
      this.shouldReturnFromHere = true
    }
    this.applySelectedFilters = selectedFilters
    this.searchContentLoader = true
    this.compentencyKeyExist = false
    this.searchRequestCourse = new SearchV4Request([
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey,
    ])
    this.searchRequestCourse.request.limit = this.initialPaginationSize
    this.searchRequestCourse.request.filters.courseCategory = []
    this.searchRequestCourse.request.filters.avgRating = {}

    this.searchRequestEvents = new SearchV4Request([])
    this.searchRequestEvents.request.limit = this.initialPaginationSize

    this.searchRequestResources = new SearchV4Request([])
    this.searchRequestResources.request.limit = this.initialPaginationSize

    this.searchRequestExternal = new SearchExternalRequest([
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey,
    ])
    this.searchRequestExternal.pageNumber = 0
    this.searchRequestExternal.pageSize = this.initialPaginationSize

    this.searchRequestCommunities = new SearchCommunitiesRequest([
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey,
    ])

    this.searchRequestCommunities.pageNumber = 0
    this.searchRequestCommunities.pageSize = this.initialPaginationSize

    this.searchRequestPeoples = new SearchPeoplesRequest()
    this.searchRequestPeoples.limit = this.initialPaginationSize
    this.searchRequestPeoples.offset = 0

    if (this.searchSortFilter === SortType.MostRelevent) {
      if (this.seeAllResult === '') {
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by = {}
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by = {}
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by = {}
      }
    } else if (this.searchSortFilter === SortType.RecentlyAdded) {
      if (this.seeAllResult === '') {
        this.searchRequestCourse.request.sort_by.createdOn = 'desc'
        this.searchRequestEvents.request.sort_by.startDate = 'desc'
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by.createdOn = 'desc'
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by.startDate = 'desc'
      } else if (this.seeAllResult === SearchCategory.Communities) {
        this.searchRequestCommunities.orderDirection = 'desc'
      } else if (this.seeAllResult === SearchCategory.People) {
        delete this.searchRequestPeoples?.sort_by?.firstName
        this.searchRequestPeoples.sort_by.createdDate = 'desc'
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by.createdOn = 'desc'
      }
      else if (this.seeAllResult === SearchCategory.ExternalContents) {
        this.searchRequestExternal.orderBy = 'createdOn'
      }
    } else if (this.searchSortFilter === SortType.HighestRated) {
      if (this.seeAllResult === '') {
        this.searchRequestCourse.request.sort_by.avgRating = 'desc'
        this.searchRequestEvents.request.sort_by.avgRating = 'desc'
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by.avgRating = 'desc'
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by.avgRating = 'desc'
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by.avgRating = 'desc'
      }
    } else if (this.searchSortFilter === SortType.Ascending) {
      this.searchRequestPeoples.sort_by.firstName = SortType.Ascending
    } else if (this.searchSortFilter === SortType.Descending) {
      this.searchRequestPeoples.sort_by.firstName = SortType.Descending
    } else if (this.searchSortFilter === SortType.AtoZ) {
      if (this.seeAllResult === '') {
        this.searchRequestCourse.request.sort_by.name = SortType.Ascending
        this.searchRequestEvents.request.sort_by.name = SortType.Ascending
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by.name = SortType.Ascending
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by.name = SortType.Ascending
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by.name = SortType.Ascending
      }
      else if (this.seeAllResult === SearchCategory.ExternalContents) {
        this.searchRequestExternal.orderDirection = SortType.Ascending
      }

    } else if (this.searchSortFilter === SortType.ZtoA) {
      if (this.seeAllResult === '') {
        this.searchRequestCourse.request.sort_by.name = SortType.Descending
        this.searchRequestEvents.request.sort_by.name = SortType.Descending
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by.name = SortType.Descending
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by.name = SortType.Descending
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by.name = SortType.Descending
      } else if (this.seeAllResult === SearchCategory.ExternalContents) {
        this.searchRequestExternal.orderDirection = SortType.Descending
      }
    }

    this.resetPagination()

    Object.keys(selectedFilters).forEach((key) => {
      if (selectedFilters[key] && Array.isArray(selectedFilters[key])) {
        if (key === FacetType.AvgRating) {
          const ratings = selectedFilters[key]
            .map((val: string) => parseFloat(val.split(' ')[0]))
            .filter((num: any) => !isNaN(num))

          if (ratings.length > 0) {
            this.searchRequestCourse.request.filters.avgRating = {
              '>=': String(Math.min(...ratings)),
            }
          }
        } else if (key === FacetType.Language) {
          this.searchRequestCourse.request.filters.language =
            selectedFilters[key]
        } else if (key === FacetType.Organization) {
          this.searchRequestCourse.request.filters.organisation =
            selectedFilters[key]
        } else if (key === this.competencyAreaNameKey) {
          this.searchRequestCourse.request.filters[this.competencyAreaNameKey] =
            selectedFilters[key]
          this.searchRequestEvents.request.filters[this.competencyAreaNameKey] =
            selectedFilters[key]
          this.searchRequestCommunities.filterCriteriaMap[this.competencyAreaNameKey] = selectedFilters[key]
          this.searchRequestExternal.filterCriteriaMap[this.competencyAreaNameKey] = selectedFilters[key]
          this.compentencyKeyExist = true
        } else if (key === this.competencyThemeKey) {
          this.searchRequestCourse.request.filters[this.competencyThemeKey] =
            selectedFilters[key]
          this.searchRequestEvents.request.filters[this.competencyThemeKey] =
            selectedFilters[key]
          this.searchRequestCommunities.filterCriteriaMap[this.competencyThemeKey] = selectedFilters[key]
          this.searchRequestExternal.filterCriteriaMap[this.competencyThemeKey] = selectedFilters[key]
          this.compentencyKeyExist = true
        } else if (key === this.competencySubThemeKey) {
          this.searchRequestCourse.request.filters[this.competencySubThemeKey] =
            selectedFilters[key]
          this.searchRequestEvents.request.filters[this.competencySubThemeKey] =
            selectedFilters[key]
          this.searchRequestCommunities.filterCriteriaMap[this.competencySubThemeKey] = selectedFilters[key]
          this.searchRequestExternal.filterCriteriaMap[this.competencySubThemeKey] = selectedFilters[key]
          this.compentencyKeyExist = true
        } else if (key === SearchCategory.Events) {
          this.constructQueryParam('events')
          this.seeAllResult = SearchCategory.Events
          this.applyFilterToCaategoryType()
        } else if (key === SearchCategory.Courses) {
          this.constructQueryParam('courses')
          this.seeAllResult = SearchCategory.Courses
          this.applyFilterToCaategoryType()
        } else if (key === SearchCategory.Resources) {
          this.constructQueryParam('resources')
          this.seeAllResult = SearchCategory.Resources
          this.applyFilterToCaategoryType()
        }
        else if (key === 'Case Study') {
          this.searchRequestCourse.request.filters.sectorId = [
            ...selectedFilters[key],
          ]
        } else if (key === SearchCategory.People) {
          this.constructQueryParam('peoples')
          this.seeAllResult = SearchCategory.People
          this.applyFilterToCaategoryType()
        } else if (key === SearchCategory.Communities) {
          this.constructQueryParam('communities')
          this.seeAllResult = SearchCategory.Communities
          this.applyFilterToCaategoryType()
        } else if (key === 'typeOfEvents') {
          const currentEpochTime = moment().valueOf()
          const tomorrowEpochTime = moment().add(1, 'day').startOf('day').valueOf()
          this.resetEventsTypesRequest()
          if (selectedFilters[key][0] === 'live') {
            this.searchRequestEvents.request.filters.startDateTimeInEpoch = {
              '<=': currentEpochTime,
            }
            this.searchRequestEvents.request.filters.endDateTimeInEpoch = {
              '>=': currentEpochTime,
            }
          } else if (selectedFilters[key][0] === 'upcoming') {
            this.searchRequestEvents.request.filters.startDateTimeInEpoch = {
              '>=': tomorrowEpochTime,
            }
          } else if (selectedFilters[key][0] === 'past events') {
            this.searchRequestEvents.request.filters.endDateTimeInEpoch = {
              '<=': currentEpochTime,
            }
          }
        } else if (key === 'competencyArea') {
          this.searchRequestCommunities.filterCriteriaMap.competencyArea = [
            ...selectedFilters[key],
          ]
        } else if (key === 'orgName') {
          this.searchRequestCommunities.filterCriteriaMap.orgName = [
            ...selectedFilters[key],
          ]
        } else if (key === 'topicName') {
          this.searchRequestCommunities.filterCriteriaMap.topicName = [
            ...selectedFilters[key],
          ]
        } else if (key === 'profileDetails.professionalDetails.designation') {
          this.searchRequestPeoples.filters[key] = [...selectedFilters[key]]
        } else if (key === 'rootOrgName') {
          this.searchRequestPeoples.filters[key] = [...selectedFilters[key]]
        }
        else if (key === 'sourceName') {
          this.searchRequestEvents.request.filters.sourceName = [
            ...selectedFilters[key],
          ]
        }
        else if (key === 'resourceType') {
          const orgId = _.get(this.configSvc, 'userProfile.userRootOrg.id', '')
          this.searchRequestEvents.request.filters.resourceType = [
            ...selectedFilters[key],
          ]
          if (selectedFilters[key].length && selectedFilters[key].includes('samuhik charcha')) {
            this.searchRequestEvents.request.filters.createdFor = [orgId]
          }
        }
        else if (key === 'sectorId') {
          this.searchRequestCourse.request.filters.sectorId = [
            ...selectedFilters[key],
          ]
        }
        else if (key === 'subSectorId') {
          this.searchRequestCourse.request.filters.subSectorId = [
            ...selectedFilters[key],
          ]
        }
        else if (key === FacetType.sectorNames_v1) {
          this.searchRequestCourse.request.filters[FacetType.sectorNames_v1] = [
            ...selectedFilters[key],
          ]
          this.searchRequestResources.request.filters[FacetType.sectorNames_v1] = [
            ...selectedFilters[key]]
        }
        else if (key === FacetType.subSectorNames_v1) {
          this.searchRequestCourse.request.filters[FacetType.subSectorNames_v1] = [
            ...selectedFilters[key],
          ]
          this.searchRequestResources.request.filters[FacetType.subSectorNames_v1] = [
            ...selectedFilters[key],
          ]
        }
        else if (key === FacetType.sectorNameResource) {
          this.searchRequestResources.request.filters[FacetType.sectorNameResource] = [
            ...selectedFilters[key],
          ]
        }
        else if (key === FacetType.subSectorNameResource) {
          this.searchRequestResources.request.filters[FacetType.subSectorNameResource] = [
            ...selectedFilters[key],
          ]
        }
        else if (key === FacetType.resourceCategory) {
          this.searchRequestResources.request.filters[FacetType.resourceCategory] = [
            ...selectedFilters[key],
          ]
        }
        else if (key === SearchCategory.ExternalContents) {
          this.constructQueryParam(SearchCategory.ExternalContents)
          this.seeAllResult = SearchCategory.ExternalContents
          this.applyFilterToCaategoryType()
        }
        else if (key === FacetType.contentPartners) {
          this.searchRequestExternal.filterCriteriaMap[FacetType.contentPartners] = [
            ...selectedFilters[key],
          ]
        }
        else if (key === FacetType.topic) {
          this.searchRequestExternal.filterCriteriaMap[FacetType.topic] = [
            ...selectedFilters[key],
          ]
        }
        else {
          this.searchRequestCourse.request.filters.courseCategory!.push(
            ...selectedFilters[key]
          )
        }
      }
    })

    if (!Object.keys(selectedFilters).includes('typeOfEvents')) {
      this.resetEventsTypesRequest()
    }

    if (!Object.keys(selectedFilters).includes(this.competencyAreaNameKey)) {
      // this.resetEventsTypesRequest()
      delete this.searchRequestEvents.request.filters[this.competencyAreaNameKey]
    }

    if (this.isExploreContentTab && Object.keys(selectedFilters).length === 1) {
      this.searchCourses()
      this.searchContentLoader = false
    }

    this.deleteFilterKeys()
    if (this.shouldReturnFromHere) {
      this.shouldReturnFromHere = false
      return
    }

    if (
      this.seeAllResult === SearchCategory.Courses ||
      this.seeAllResult === SearchCategory.CaseStudy
    ) {
      this.searchCourses()
    } else if (this.seeAllResult === SearchCategory.Events) {
      this.searchEvents()
    } else if (this.seeAllResult === SearchCategory.Resources) {
      this.searchResources()
    }
    else if (this.seeAllResult === SearchCategory.People) {
      this.searchPeople()
    } else if (this.seeAllResult === SearchCategory.Communities) {
      this.searchcommunities()
    } else if (this.seeAllResult === SearchCategory.ExternalContents) {
      this.searchExternalContents()
    } else {
      await this.searchCourses()
      await this.searchEvents()
      this.searchPeople()
      this.searchcommunities()
    }

    this.searchContentLoader = false

  }

  private checkIfExploreContentTab(): void {
    this.activated.queryParams
      .pipe(takeUntil(this.destroy$))
      .subscribe(params => {
        this.isExploreContentTab = !!params['tab']
        if (this.isExploreContentTab) {
          this.searchSortFilter = SortType.RecentlyAdded
          this.searchRequestCourse.request.sort_by.createdOn = 'desc'
        }
      })
  }

  isCategoryEnabled(categoryValue: string): boolean {
    const searchConfig = this.configSvc.globalConfig?.searchCategories
    if (!searchConfig) { return true }
    const key = categoryValue || 'all'
    return searchConfig[key] !== false
  }

  isCategoryActive(categoryValue: string): boolean {
    if (!this.isCategoryEnabled(categoryValue)) {
      return false
    }
    if (this.searchCategories.length > 1) {
      return this.searchCategories.includes(categoryValue)
    }
    return true
  }

  // Drives the result-meta header's visibility: once loading settles, show it as long as
  // some category was actually part of the search, regardless of whether it found anything.
  get hasActiveSearchCategory(): boolean {
    return ['courses', 'events', 'peoples', 'communities', 'resources', 'external-contents']
      .some(category => this.isCategoryActive(category))
  }

  get isMultiCategorySearch(): boolean {
    return this.searchCategories.length > 1
  }

  // Searches every category enabled in global-config, optionally restricted to onlyCategories
  // (Phase 2's multi-pill selection). Leaves seeAllResult untouched ('' from resetAllSearchParams),
  // which is what makes the template render one header+cards section per populated category.
  async searchEnabledCategories(onlyCategories?: string[]) {
    const shouldSearch = (category: string) =>
      this.isCategoryEnabled(category) && (!onlyCategories || onlyCategories.includes(category))

    this.searchedCategoriesCount = [
      SearchCategory.Courses, SearchCategory.Events, SearchCategory.People,
      SearchCategory.Communities, SearchCategory.Resources, SearchCategory.ExternalContents,
    ].filter(shouldSearch).length

    if (shouldSearch(SearchCategory.Courses)) {
      await this.searchCourses()
      this.trackZeroResult(SearchResultCardCategory.Courses, this.courseSearchTotalCount)
    }
    if (shouldSearch(SearchCategory.Events)) {
      await this.searchEvents()
      this.trackZeroResult(SearchResultCardCategory.Events, this.eventSearchTotalCount)
    }
    if (shouldSearch(SearchCategory.People)) {
      await this.searchPeople()
      this.trackZeroResult(SearchResultCardCategory.Peoples, this.peopleSearchTotalCount)
    }
    if (shouldSearch(SearchCategory.Communities)) {
      await this.searchcommunities()
      this.trackZeroResult(SearchResultCardCategory.Communities, this.communitiesSearchTotalCount)
    }
    if (shouldSearch(SearchCategory.Resources)) {
      await this.searchResources()
      this.trackZeroResult(SearchResultCardCategory.Resources, this.resourcesSearchTotalCount)
    }
    if (shouldSearch(SearchCategory.ExternalContents)) {
      await this.searchExternalContents()
      this.trackZeroResult(SearchResultCardCategory.ExternalContents, this.externalSearchTotalCount)
    }

    this.searchContentLoader = false
  }

  // Keeps zeroResultCategories in sync: adds the category label when its count is empty, removes it otherwise.
  trackZeroResult(category: SearchResultCardCategory, count: number) {
    const label = ZERO_RESULT_CATEGORY_LABELS[category]
    this.zeroResultCategories = this.zeroResultCategories.filter(item => item !== label)
    if (!count) {
      this.zeroResultCategories.push(label)
    }
  }

  // Delete the empty request param from resuest body
  deleteFilterKeys() {
    const removeEmpty = (obj: any, keys: string[], isObjectCheck = false) => {
      keys.forEach((key) => {
        const value = obj[key]
        if (
          value &&
          ((isObjectCheck && Object.keys(value).length === 0) ||
            (!isObjectCheck && value.length === 0))
        ) {
          delete obj[key]
        }
      })
    }

    // For searchRequestCourse
    const courseFilters = this.searchRequestCourse?.request?.filters || {}
    removeEmpty(
      courseFilters,
      [FacetType.Language, FacetType.Organization, FacetType.sectorId, FacetType.subSectorId],
      false
    )
    removeEmpty(courseFilters, [FacetType.AvgRating], true)
    removeEmpty(
      courseFilters,
      [
        this.competencyAreaNameKey,
        this.competencySubThemeKey,
        FacetType.sectorNames_v1,
        FacetType.subSectorNames_v1,
      ],
      false
    )

    // For searchRequestCommunities
    const communityFilters =
      this.searchRequestCommunities?.filterCriteriaMap || {}
    removeEmpty(
      communityFilters,
      ['competencyArea', 'orgName', 'topicName'],
      false
    )
    removeEmpty(
      communityFilters,
      [
        this.competencyAreaNameKey,
        this.competencyThemeKey,
        this.competencySubThemeKey,
      ],
      false
    )

    // For searchRequestPeoples
    const peopleFilters = this.searchRequestPeoples?.filters || {}
    removeEmpty(
      peopleFilters,
      ['rootOrgName', 'profileDetails.professionalDetails.designation'],
      false
    )

    // For searchRequestEvents
    const eventFilters = this.searchRequestEvents?.request?.filters || {}
    removeEmpty(eventFilters, [FacetType.SourceName, 'resourceType'], false)
    removeEmpty(
      eventFilters,
      [
        this.competencyAreaNameKey,
        this.competencyThemeKey,
        this.competencySubThemeKey,
      ],
      false
    )

    // For searchRequestResources
    const resourceFilters = this.searchRequestResources?.request?.filters || {}
    removeEmpty(
      resourceFilters,
      [FacetType.sectorNameResource, FacetType.subSectorNameResource],
      false
    )

    // For searchRequestResources
    const externalFilters = this.searchRequestExternal.filterCriteriaMap || {}
    removeEmpty(
      externalFilters,
      [FacetType.contentPartners,
      FacetType.topic,
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey
      ],
      false
    )
  }


  async seeAllResults(category: string) {
    if (!this.isCategoryEnabled(category)) {
      this.searchContentLoader = false
      return
    }
    this.seeAllResult = category
    if (category === SearchCategory.Courses) {
      this.eventSearchTotalCount = 0
      this.peopleSearchTotalCount = 0
      this.communitiesSearchTotalCount = 0
      this.resourcesSearchTotalCount = 0
      this.externalSearchTotalCount = 0

      this.searchRequestCourse.request.limit = this.initialPaginationSize
      await this.searchCourses()
      this.combinedFacets = [this.coursesFacets]
      // this.getCompetencyHierichy();
    } else if (category === SearchCategory.CaseStudy) {
      this.eventSearchTotalCount = 0
      this.peopleSearchTotalCount = 0
      this.communitiesSearchTotalCount = 0
      this.resourcesSearchTotalCount = 0
      this.externalSearchTotalCount = 0

      this.searchRequestCourse.request.limit = this.initialPaginationSize
      this.searchRequestCourse.request.filters.courseCategory = ['Case Study']
      await this.searchCourses()
      this.combinedFacets = [this.coursesFacets]
      // this.getCompetencyHierichy();
    } else if (category === SearchCategory.Events) {
      this.courseSearchTotalCount = 0
      this.peopleSearchTotalCount = 0
      this.communitiesSearchTotalCount = 0
      this.resourcesSearchTotalCount = 0
      this.externalSearchTotalCount = 0

      this.searchRequestEvents.request.limit = this.initialPaginationSize
      await this.searchEvents()
      this.combinedFacets = [this.eventsFacets]
      // this.getCompetencyHierichy();
      this.processTypeOfEventsFilter()
    } else if (category === SearchCategory.People) {
      this.courseSearchTotalCount = 0
      this.eventSearchTotalCount = 0
      this.communitiesSearchTotalCount = 0
      this.resourcesSearchTotalCount = 0
      this.externalSearchTotalCount = 0

      this.searchRequestPeoples.limit = this.initialPaginationSize
      await this.searchPeople()
      this.combinedFacets = this.peoplesFacets.length ? [this.peoplesFacets] : []
    } else if (category === SearchCategory.Communities) {
      this.courseSearchTotalCount = 0
      this.eventSearchTotalCount = 0
      this.peopleSearchTotalCount = 0
      this.resourcesSearchTotalCount = 0
      this.externalSearchTotalCount = 0

      this.searchRequestCommunities.pageSize = this.initialPaginationSize
      await this.searchcommunities()
      this.combinedFacets = [this.communitiesFacets]
      // this.getCompetencyHierichy();
    } else if (category === SearchCategory.Resources) {
      this.courseSearchTotalCount = 0
      this.eventSearchTotalCount = 0
      this.communitiesSearchTotalCount = 0
      this.peopleSearchTotalCount = 0
      this.externalSearchTotalCount = 0
      this.searchRequestResources.request.limit = this.initialPaginationSize
      await this.searchResources()
      this.combinedFacets = [this.resourcesFacets]
    } else if (category === SearchCategory.ExternalContents) {
      this.courseSearchTotalCount = 0
      this.eventSearchTotalCount = 0
      this.communitiesSearchTotalCount = 0
      this.peopleSearchTotalCount = 0
      this.resourcesSearchTotalCount = 0
      this.searchRequestExternal.pageSize = this.initialPaginationSize

      await this.searchExternalContents()
      this.combinedFacets = [this.externalFacets]
    }
    this.trackSingleCategoryResult(category)
    // this.scrollToTop();
    this.searchContentLoader = false
  }

  // Single-category (see all) search: keeps the zero-result state in sync with the one searched category.
  trackSingleCategoryResult(category: string) {
    const counts: { [key: string]: number } = {
      [SearchCategory.Courses]: this.courseSearchTotalCount,
      [SearchCategory.CaseStudy]: this.courseSearchTotalCount,
      [SearchCategory.Events]: this.eventSearchTotalCount,
      [SearchCategory.People]: this.peopleSearchTotalCount,
      [SearchCategory.Communities]: this.communitiesSearchTotalCount,
      [SearchCategory.Resources]: this.resourcesSearchTotalCount,
      [SearchCategory.ExternalContents]: this.externalSearchTotalCount,
    }
    if (!(category in counts)) {
      return
    }
    this.zeroResultCategories = []
    this.searchedCategoriesCount = 1
    this.trackZeroResult(
      (category === SearchCategory.CaseStudy ? SearchCategory.Courses : category) as SearchResultCardCategory,
      counts[category]
    )
  }

  resetAllSearchParams() {
    this.searchRequestCourse = new SearchV4Request([
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey,
    ])
    this.searchRequestEvents = new SearchV4Request([
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey,
    ])
    this.searchRequestPeoples = new SearchPeoplesRequest()
    this.searchRequestCommunities = new SearchCommunitiesRequest([
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey,
    ])

    this.searchRequestResources = new SearchV4Request([])
    this.searchRequestExternal = new SearchExternalRequest([
      this.competencyAreaNameKey,
      this.competencyThemeKey,
      this.competencySubThemeKey,
    ])

    this.courseSearchResults = []
    this.eventsSearchResults = []
    this.peoplesSearchResults = []
    this.communitiesSearchResults = []
    this.resourcesSearchResults = []
    this.externalSearchResults = []

    this.combinedFacets = []

    this.courseSearchTotalCount = 0
    this.eventSearchTotalCount = 0
    this.peopleSearchTotalCount = 0
    this.communitiesSearchTotalCount = 0
    this.resourcesSearchTotalCount = 0
    this.externalSearchTotalCount = 0
    this.zeroResultCategories = []
    this.searchedCategoriesCount = 0

    this.seeAllResult = ''
    this.allResultsDepartmentName = new Set<string>()
    this.competencyFactet = []
  }

  async onPageChange(event: PageChangeEmitter) {
    this.searchJourneySvc.startJourney()
    // keep parent state in sync so the pagination keeps the selected page when re-rendered
    this.initialPaginationPage = event.currentPage
    this.initialPaginationSize = event.limit
    this.searchContentLoader = true
    this.scrollToTop()

    if (this.seeAllResult === SearchCategory.Courses) {
      this.searchRequestCourse.request.limit = event.limit
      this.searchRequestCourse.request.offset = (event.currentPage - 1) * event.limit

      await this.searchCourses()
    } else if (this.seeAllResult === SearchCategory.Events) {
      this.searchRequestEvents.request.limit = event.limit
      this.searchRequestEvents.request.offset = (event.currentPage - 1) * event.limit
      await this.searchEvents()
    } else if (this.seeAllResult === SearchCategory.People) {
      this.searchRequestPeoples.limit = event.limit
      this.searchRequestPeoples.offset = (event.currentPage - 1) * event.limit
      this.searchPeople()
    } else if (this.seeAllResult === SearchCategory.Resources) {
      this.searchRequestResources.request.limit = event.limit
      this.searchRequestResources.request.offset = (event.currentPage - 1) * event.limit
      await this.searchResources()
    }
    else if (this.seeAllResult === SearchCategory.ExternalContents) {
      this.searchRequestExternal.pageSize = event.limit
      this.searchRequestExternal.pageNumber = event.currentPage - 1
      await this.searchExternalContents()
    }
    else if (this.seeAllResult === SearchCategory.Communities) {
      this.searchRequestCommunities.pageSize = event.limit
      this.searchRequestCommunities.pageNumber = event.currentPage - 1
      await this.searchcommunities()
    }

    this.searchContentLoader = false

  }

  async onChangeSortSearch(event: string) {
    this.searchJourneySvc.startJourney()
    this.searchContentLoader = true
    this.searchSortFilter = event
    this.resetPagination()
    this.searchRequestCourse.request.sort_by = {}
    this.searchRequestCourse.request.offset = 0

    this.searchRequestResources.request.sort_by = {}
    this.searchRequestResources.request.offset = 0

    this.searchRequestEvents.request.sort_by = {}
    this.searchRequestEvents.request.offset = 0

    this.searchRequestCommunities.pageNumber = 0

    this.searchRequestPeoples.offset = 0

    this.searchRequestExternal.pageNumber = 0
    this.searchRequestExternal.orderDirection = ''
    if (this.seeAllResult) {
      this.searchRequestPeoples.limit = this.initialPaginationSize
      this.searchRequestEvents.request.limit = this.initialPaginationSize
      this.searchRequestCourse.request.limit = this.initialPaginationSize
      this.searchRequestCommunities.pageSize = this.initialPaginationSize
      this.searchRequestResources.request.limit = this.initialPaginationSize
      this.searchRequestExternal.pageSize = this.initialPaginationSize
    } else {
      this.searchRequestPeoples.limit = this.initialPaginationSize
      this.searchRequestCommunities.pageSize = this.initialPaginationSize
      this.searchRequestEvents.request.limit = this.commonPageResultSize
      this.searchRequestCourse.request.limit = this.commonPageResultSize
      this.searchRequestResources.request.limit = this.commonPageResultSize
      this.searchRequestExternal.pageSize = this.initialPaginationSize
    }

    if (event === SortType.MostRelevent) {
      if (this.seeAllResult === '') {
        await this.searchCourses()
        await this.searchEvents()
        await this.searchcommunities()
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by = {}
        await this.searchCourses()
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by = {}
        await this.searchEvents()
      } else if (this.seeAllResult === SearchCategory.People) {
        this.searchRequestPeoples.sort_by = {}
        await this.searchPeople()
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by = {}
        await this.searchResources()
      }
      else if (this.seeAllResult === SearchCategory.ExternalContents) {
        this.searchRequestExternal.orderBy = 'createdOn'
        await this.searchExternalContents()
      }
    } else if (event === SortType.RecentlyAdded) {
      if (this.seeAllResult === '') {
        this.searchRequestCourse.request.sort_by.createdOn = 'desc'
        this.searchRequestEvents.request.sort_by.startDate = 'desc'
        await this.searchCourses()
        await this.searchEvents()
        await this.searchcommunities()
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by.createdOn = 'desc'
        await this.searchCourses()
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by.startDate = 'desc'
        await this.searchEvents()
      } else if (this.seeAllResult === SearchCategory.Communities) {
        this.searchRequestCommunities.orderDirection = 'desc'
        await this.searchcommunities()
      } else if (this.seeAllResult === SearchCategory.People) {
        delete this.searchRequestPeoples?.sort_by?.firstName
        this.searchRequestPeoples.sort_by.createdDate = 'desc'
        await this.searchPeople()
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by.createdOn = 'desc'
        await this.searchResources()
      }
      else if (this.seeAllResult === SearchCategory.ExternalContents) {
        this.searchRequestExternal.orderBy = 'createdOn'
        await this.searchExternalContents()
      }
    } else if (event === SortType.HighestRated) {
      if (this.seeAllResult === '') {
        this.searchRequestCourse.request.sort_by.avgRating = 'desc'
        this.searchRequestEvents.request.sort_by.avgRating = 'desc'
        await this.searchCourses()
        await this.searchEvents()
        await this.searchcommunities()
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by.avgRating = 'desc'
        await this.searchCourses()
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by.avgRating = 'desc'
        await this.searchEvents()
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by.avgRating = 'desc'
        await this.searchResources()
      }
    } else if (event === SortType.Ascending) {
      this.searchRequestPeoples.sort_by.firstName = SortType.Ascending
      await this.searchPeople()
    } else if (event === SortType.Descending) {
      this.searchRequestPeoples.sort_by.firstName = SortType.Descending
      await this.searchPeople()
    } else if (event === SortType.AtoZ) {
      if (this.seeAllResult === '') {
        this.searchRequestCourse.request.sort_by.name = SortType.Ascending
        this.searchRequestEvents.request.sort_by.name = SortType.Ascending
        await this.searchCourses()
        await this.searchEvents()
        await this.searchcommunities()
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by.name = SortType.Ascending
        await this.searchCourses()
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by.name = SortType.Ascending
        await this.searchEvents()
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by.name = SortType.Ascending
        await this.searchResources()
      }
      else if (this.seeAllResult === SearchCategory.ExternalContents) {
        this.searchRequestExternal.orderDirection = SortType.Ascending
        await this.searchExternalContents()
      }

    } else if (event === SortType.ZtoA) {
      if (this.seeAllResult === '') {
        this.searchRequestCourse.request.sort_by.name = SortType.Descending
        this.searchRequestEvents.request.sort_by.name = SortType.Descending
        await this.searchCourses()
        await this.searchEvents()
        await this.searchcommunities()
      } else if (this.seeAllResult === SearchCategory.Courses) {
        this.searchRequestCourse.request.sort_by.name = SortType.Descending
        await this.searchCourses()
      } else if (this.seeAllResult === SearchCategory.Events) {
        this.searchRequestEvents.request.sort_by.name = SortType.Descending
        await this.searchEvents()
      } else if (this.seeAllResult === SearchCategory.Resources) {
        this.searchRequestResources.request.sort_by.name = SortType.Descending
        await this.searchResources()
      }
      else if (this.seeAllResult === SearchCategory.ExternalContents) {
        this.searchRequestExternal.orderDirection = SortType.Descending
        await this.searchExternalContents()
      }
    }

    localStorage.setItem(SearchConstantLocalStorage.SortType, event)
    this.searchContentLoader = false
  }


  getFetchIgotSpecializationPrograms() {
    this.searchV3Service.microCredentialsSearch().subscribe((response: any) => {
      this.igotSpecializationPrograms = response?.result?.content || []
    }, error => {
      console.error('Error fetching iGOT Specialization Programs:', error)
    })
  }

  checkCourseEnrollmentAndCbpPlan() {
    forkJoin({
      // Cast: the consumption library bundles its own rxjs copy, so its Observable type
      // is not assignable to the portal's rxjs Observable.
      enrollmentDetails: this.enrolementDictionarySvc.getEnrolementDictionary() as unknown as Observable<any>,
      // cbpPlan: this.userService.fetchCbpPlanList(),
    }).subscribe((responses) => {
      this.enrollmentDetails = responses.enrollmentDetails || {}
      // this.cbpPlanList = responses.cbpPlan || []

      // Store enrollmentDetails in IndexedDB
      if (responses.enrollmentDetails) {
        this.indexedDbService.setEnrollmentDetails(responses.enrollmentDetails)
          .catch(error => console.error('Failed to store enrollmentDetails in IndexedDB:', error))
      }
      if (this.courseSearchResults.some(content => content?.completionSurveyLink &&
        _.isNil(content?.surveyCompletionStatus))) {
        this.searchCourses()
      }
    })
  }

  getAllConnectionRequests() {
    this.networkV2Service
      .fetchAllConnectionRequests()
      .subscribe((requests: any) => {
        this.connectionRequestsSent = requests.result.data

        if (this.peoplesSearchResults && this.peoplesSearchResults.length > 0) {
          // Filter all the connection requests sent
          if (
            this.connectionRequestsSent &&
            this.connectionRequestsSent.length > 0
          ) {
            this.connectionRequestsSent.map((user: any) => {
              const userid = user.id || user.identifier || user.wid || user.userId
              if (userid) {
                this.peoplesSearchResults.forEach((usr: any) => {
                  if ((usr.userId || usr.wid) === userid) {
                    usr['requestSent'] = true
                  }
                })
              }
            })
          }
        }
      })
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // One shared, manually computed offset for every category so they all land at the exact
  // same distance from the header, rather than depending on scrollIntoView/scroll-margin-top,
  // which can differ slightly between sections depending on each one's own box model.
  private readonly categoryScrollClearance = 123

  scrollToCategory(category: string): void {
    const element = document.getElementById(category)
    if (!element) {
      return
    }
    const targetTop = window.pageYOffset + element.getBoundingClientRect().top - this.categoryScrollClearance
    window.scrollTo({ top: Math.max(targetTop, 0), behavior: 'smooth' })
  }

  constructQueryParam(category: any) {
    const params = this.activated.snapshot.queryParams

    this.queryParams = {
      ...(params['q'] ? { q: params['q'].trim() } : {}),
      search: params['search'] || null,
      category: category || null,
      tab: null
    }
    this.queryParamChange.emit(this.queryParams)
  }

  resetPagination() {
    this.initialPaginationPage = 2
    setTimeout(() => {
      this.initialPaginationPage = 1
    })
  }

  processEventsResult(events: any) {
    let processedEvents: any = []

    let serverTime = moment()
    serverTime = serverTime.add(5, 'hours').add(30, 'minutes')
    /* tslint:disable */



    events.forEach((event: any) => {
      if (
        event.startDate &&
        event.endDate &&
        event.startTime &&
        event.endTime
      ) {
        // Conver current time into milliseconds
        let currentTime = new Date(serverTime.toString()).getTime() / 1000
        // Combining date and time for start event
        let evenStarttDate =
          new Date(`${event.startDate} ${event.startTime}`).getTime() / 1000
        // Combining date and time for end event
        let eventEndDate =
          new Date(`${event.endDate} ${event.endTime}`).getTime() / 1000
        if (currentTime > eventEndDate) {
          if (this.typesOfEventsFilters.includes('past events')) {
            processedEvents.push(event)
          }
        } else if (
          (currentTime <= eventEndDate &&
            currentTime >= evenStarttDate)
        ) {
          if (this.typesOfEventsFilters.includes('live')) {
            event.showLive = true
            processedEvents.push(event)
          }
        } else {
          if (this.typesOfEventsFilters.includes('upcoming')) {
            processedEvents.push(event)
          }
        }
      }
    })
    return processedEvents
  }

  async removeFilterChip(filter: any) {
    this.searchContentLoader = true
    this.filtersChipFromLearn = this.filtersChipFromLearn.filter(ele => ele !== filter)
    this.searchRequestCourse.request.filters.courseCategory = this.filtersChipFromLearn

    if (!this.filtersChipFromLearn.length) {
      this.sideNavBarOpened = true
      this.seeAllResults(SearchCategory.Courses)
      return
    }

    await this.searchCourses()
    this.searchContentLoader = false

  }

  async processTypeOfEventsFilter() {
    const typeOfEvents = ['live', 'upcoming', 'past events']
    const eventCounts: any[] = []

    for (const type of typeOfEvents) {
      const searchRequestEvents = new SearchV4Request([])
      searchRequestEvents.request.query = this.statedata?.param
      searchRequestEvents.request.filters.contentType = 'Event'
      searchRequestEvents.request.fields = SearchEventFields
      searchRequestEvents.request.facets = ["startDateTimeInEpoch"]

      delete searchRequestEvents.request.filters?.courseCategory
      delete searchRequestEvents.request.sort_by?.createdOn

      const currentEpochTime = moment().valueOf()
      // const endOfDayEpochTime = moment().endOf('day').valueOf();
      const tomorrowEpochTime = moment().add(1, 'day').startOf('day').valueOf()

      if (type === 'live') {
        searchRequestEvents.request.filters.startDateTimeInEpoch = {
          '<=': currentEpochTime,
        }
        searchRequestEvents.request.filters.endDateTimeInEpoch = {
          '>=': currentEpochTime,
        }
      } else if (type === 'upcoming') {
        searchRequestEvents.request.filters.startDateTimeInEpoch = {
          '>=': tomorrowEpochTime,
        }
      } else if (type === 'past events') {
        searchRequestEvents.request.filters.endDateTimeInEpoch = {
          '<=': currentEpochTime,
        }
      }
      const result = await this.searchV3Service.searchCoursesv4(searchRequestEvents)
      eventCounts.push({
        name: type,
        count: result?.result?.count || 0,
        isChecked: false,
        displayName: type,
      })
    }

    this.typesOfEventsFilters = eventCounts
  }

  resetEventsTypesRequest() {
    if (this.searchRequestEvents.request.filters.startDateTimeInEpoch) {
      delete this.searchRequestEvents.request.filters.startDateTimeInEpoch
    }
    if (this.searchRequestEvents.request.filters.endDateTimeInEpoch) {
      delete this.searchRequestEvents.request.filters.endDateTimeInEpoch
    }
  }

  async applyFilterToCaategoryType() {
    const params = this.activated.snapshot.queryParams
    const category = params['category']

    const keys = Object.keys(this.applySelectedFilters)
    if (keys.length === 1 && category === this.seeAllResult && this.applySelectedFilters[keys[0]].length) {
      if (
        this.seeAllResult === SearchCategory.Courses ||
        this.seeAllResult === SearchCategory.CaseStudy
      ) {
        await this.searchCourses()
      } else if (this.seeAllResult === SearchCategory.Events) {
        await this.searchEvents()
      } else if (this.seeAllResult === SearchCategory.Resources) {
        await this.searchResources()
      } else if (this.seeAllResult === SearchCategory.People) {
        await this.searchPeople()
      } else if (this.seeAllResult === SearchCategory.Communities) {
        await this.searchcommunities()
      } else if (this.seeAllResult === SearchCategory.ExternalContents) {
        await this.searchExternalContents()
      }

      this.searchContentLoader = false
    }
  }
}
