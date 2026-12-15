import { of, throwError } from 'rxjs'
import { readFileSync } from 'fs'
import { join } from 'path'

// `learn-search.component.ts` pulls in `GbSearchService`, which in turn pulls SEARCH_SORT_DROPDOWN
// in from the `@ws/author` barrel. That barrel drags in unrelated modules with broken non-relative
// imports that Jest cannot resolve. Mocking the barrel keeps this spec isolated from that breakage
// (see gb-search.service.spec.ts, which uses the same mock for the same reason).
jest.mock('@ws/author', () => ({
  SEARCH_SORT_DROPDOWN: [
    { name: 'Most Relevant', value: 'most_relevant' },
    { name: 'Recently Added (Newest)', value: 'recently_added_newest' },
    { name: 'Highest Rated', value: 'highest_rated' },
    { name: 'A-Z', value: 'a-z' },
    { name: 'Z-A', value: 'z-a' },
  ],
}))

// `@sunbird-cb/utils-v2` and `@sunbird-cb/consumption` resolve from the sibling sb-cb-ui-components
// checkout, whose transitive deps (telemetry SDK, ckeditor5, ...) Jest cannot load. The component
// only uses their services as injected types, so lightweight stubs keep this spec isolated.
jest.mock('@sunbird-cb/utils-v2', () => ({
  IndexedDbService: jest.fn(),
  ConfigurationsService: jest.fn(),
  EventService: jest.fn(),
  MultilingualTranslationsService: jest.fn(),
  UtilityService: jest.fn(),
  ValueService: jest.fn(),
}), { virtual: true })

jest.mock('@sunbird-cb/consumption', () => ({
  ContentDictionaryService: jest.fn(),
}), { virtual: true })

// `@sunbird-cb/collection` is not published to node_modules in this workspace at all (only its
// sibling packages are). The component only uses `WidgetUserService` and `NsContent` as TS types,
// but ts-jest keeps the import statement at runtime, so it must be virtually mocked to resolve.
jest.mock('@sunbird-cb/collection', () => ({
  WidgetUserService: jest.fn(),
  NsContent: {},
}), { virtual: true })

import { LearnSearchComponent } from './learn-search.component'
import {
  SearchCategory,
  SortType,
  FacetType,
  SearchConstantLocalStorage,
} from '../../models/search-v3.model'

describe('LearnSearchComponent (No TestBed)', () => {
  let mockSearchV3Service: any
  let mockConfigSvc: any
  let mockEvents: any
  let mockActivated: any
  let mockValueSvc: any
  let mockTranslate: any
  let mockRouter: any
  let mockLangtranslations: any
  let mockUserService: any
  let mockNetworkV2Service: any
  let mockIndexedDbService: any
  let mockUtilitySvc: any
  let mockContentDictionarySvc: any
  let mockEnrolementDictionarySvc: any
  let mockSearchJourneySvc: any

  const defaultCourseResult = { result: { content: [], count: 0, facets: [] } }
  const defaultEventResult = { result: { count: 0, facets: [], Event: [] } }
  const defaultPeopleResult = { result: { response: { content: [], count: 0, facets: [] } } }
  const defaultResourceResult = { result: { content: [], count: 0, facets: [] } }
  const defaultCommunityResult = { result: { search_results: { data: [], totalCount: 0, facets: {} } } }
  const defaultExternalResult = { data: [], totalCount: 0, facets: {} }

  const createComponent = (queryParams: any = {}): any => {
    mockActivated.queryParams = of(queryParams)
    return new LearnSearchComponent(
      mockSearchV3Service,
      mockConfigSvc,
      mockEvents,
      mockActivated,
      mockValueSvc,
      mockTranslate,
      mockRouter,
      mockLangtranslations,
      // mockUserService,
      mockNetworkV2Service,
      mockIndexedDbService,
      mockUtilitySvc,
      mockContentDictionarySvc,
      mockEnrolementDictionarySvc,
      mockSearchJourneySvc,
    )
  }

  beforeEach(() => {
    localStorage.clear()

    mockSearchV3Service = {
      searchCoursesv5: jest.fn().mockResolvedValue(defaultCourseResult),
      searchCoursesv4: jest.fn().mockResolvedValue(defaultEventResult),
      searchConnections: jest.fn().mockResolvedValue(defaultPeopleResult),
      searchResource: jest.fn().mockResolvedValue(defaultResourceResult),
      searchCommunity: jest.fn().mockReturnValue(Promise.resolve(defaultCommunityResult)),
      searchExternalContent: jest.fn().mockReturnValue(Promise.resolve(defaultExternalResult)),
      getApplicationsById: jest.fn().mockReturnValue({ toPromise: jest.fn().mockResolvedValue({ result: { response: [] } }) }),
      microCredentialsSearch: jest.fn().mockReturnValue(of({ result: { content: [] } })),
      enrollmentDictionary: jest.fn().mockReturnValue(of({})),
    }

    mockConfigSvc = {
      compentency: {
        '': {
          vKey: 'v4',
          vCompetencyArea: 'compArea',
          vCompetencyTheme: 'compTheme',
          vCompetencySubTheme: 'compSubTheme',
        },
      },
      userProfile: { departmentName: 'Dept', userId: 'user-1', userRootOrg: { id: 'org-1' } },
      unMappedUser: { profileDetails: { profileStatus: 'VERIFIED' } },
      instanceConfig: { logos: { defaultContent: 'thumb.png' } },
      globalConfig: { searchCategories: {} },
    }

    mockEvents = { raiseInteractTelemetry: jest.fn() }

    mockActivated = { queryParams: of({}), snapshot: { queryParams: {} } }

    mockValueSvc = { isLtMedium$: of(false) }

    mockTranslate = {
      setDefaultLang: jest.fn(),
      use: jest.fn(),
      get: jest.fn().mockReturnValue(of('No results found')),
    }

    mockRouter = {
      navigate: jest.fn(),
      url: '/app/search/learn',
      parseUrl: jest.fn((url: string) => ({
        queryParams: Array.from(new URL(url, 'http://localhost').searchParams.entries()).reduce(
          (acc: any, [k, v]) => ({ ...acc, [k]: v }), {}),
      })),
    }

    mockLangtranslations = { translateLabel: jest.fn().mockReturnValue('translated-label') }

    mockUserService = { fetchCbpPlanList: jest.fn().mockReturnValue(of([])) }

    mockNetworkV2Service = { fetchAllConnectionRequests: jest.fn().mockReturnValue(of({ result: { data: [] } })) }

    mockIndexedDbService = {
      getEnrollmentDetails: jest.fn().mockResolvedValue(null),
      setEnrollmentDetails: jest.fn().mockResolvedValue(undefined),
    }

    mockUtilitySvc = { setRouteData: jest.fn() }
    mockEnrolementDictionarySvc = { getEnrolementDictionary: jest.fn().mockReturnValue(of(null)) }
    mockSearchJourneySvc = { getCdata: jest.fn().mockReturnValue({ id: 'search-id', type: 'global-search' }), startJourney: jest.fn().mockReturnValue('search-id'), setClickedContent: jest.fn() }
    mockContentDictionarySvc = { getContent: jest.fn((id: string) => of({ identifier: id, name: `content-${id}` })) }
  })

  afterEach(() => {
    jest.restoreAllMocks()
    jest.useRealTimers()
  })

  // ---------------------------------------------------------------------
  // constructor
  // ---------------------------------------------------------------------
  describe('constructor', () => {
    it('creates the component with isExploreContentTab false when there is no tab query param', () => {
      const component = createComponent({})
      expect(component).toBeTruthy()
      expect(component.isExploreContentTab).toBe(false)
    })

    it('sets isExploreContentTab and RecentlyAdded sort when the tab query param is present', () => {
      const component = createComponent({ tab: 'explore' })
      expect(component.isExploreContentTab).toBe(true)
      expect(component.searchSortFilter).toBe(SortType.RecentlyAdded)
      expect(component.searchRequestCourse.request.sort_by.createdOn).toBe('desc')
    })

    it('sets the translate language from localStorage when websiteLanguage is present', () => {
      localStorage.setItem('websiteLanguage', 'fr')
      createComponent({})
      expect(mockTranslate.setDefaultLang).toHaveBeenCalledWith('en')
      expect(mockTranslate.use).toHaveBeenCalledWith('fr')
    })

    it('does not touch translate language when websiteLanguage is absent', () => {
      createComponent({})
      expect(mockTranslate.setDefaultLang).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------
  // ngOnInit
  // ---------------------------------------------------------------------
  describe('ngOnInit', () => {
    it('sets currentUserDept, defaultThumbnail, statedata and triggers dependent calls', () => {
      const component = createComponent({})
      component.searchQuery = { query: 'abc', nlp: '', searchCategory: '' }
      component.ngOnInit()

      expect(component.currentUserDept).toBe('Dept')
      expect(component.defaultThumbnail).toBe('thumb.png')
      expect(component.statedata).toEqual({ param: 'abc', path: 'Search' })
      // CBP plan API is no longer called from search
      expect(mockUserService.fetchCbpPlanList).not.toHaveBeenCalled()
      expect(mockEnrolementDictionarySvc.getEnrolementDictionary).toHaveBeenCalled()
      expect(mockSearchV3Service.microCredentialsSearch).toHaveBeenCalled()
    })

    it('uses nlp value for statedata param when present', () => {
      const component = createComponent({})
      component.searchQuery = { query: 'abc', nlp: 'nlp-value', searchCategory: '' }
      component.ngOnInit()
      expect(component.statedata).toEqual({ param: 'nlp-value', path: 'Search' })
    })

    it('does not set currentUserDept when userProfile has no departmentName', () => {
      mockConfigSvc.userProfile = {}
      const component = createComponent({})
      component.searchQuery = { query: 'abc', nlp: '', searchCategory: '' }
      component.ngOnInit()
      expect(component.currentUserDept).toBe('')
    })

    it('leaves defaultThumbnail empty when instanceConfig is missing', () => {
      mockConfigSvc.instanceConfig = undefined
      const component = createComponent({})
      component.searchQuery = { query: 'abc', nlp: '', searchCategory: '' }
      component.ngOnInit()
      expect(component.defaultThumbnail).toBe('')
    })

    it('reflects isLtMedium$ into sideNavBarOpened and screenSizeIsLtMedium', () => {
      mockValueSvc.isLtMedium$ = of(true)
      const component = createComponent({})
      component.searchQuery = { query: 'abc', nlp: '', searchCategory: '' }
      component.ngOnInit()
      expect(component.screenSizeIsLtMedium).toBe(true)
      expect(component.sideNavBarOpened).toBe(false)
    })
  })

  // ---------------------------------------------------------------------
  // loadEnrollmentDetailsFromCache
  // ---------------------------------------------------------------------
  describe('loadEnrollmentDetailsFromCache', () => {
    it('sets enrollmentDetails when cached data exists', async () => {
      mockIndexedDbService.getEnrollmentDetails.mockResolvedValue({ a: 1 })
      const component = createComponent({})
      await component.loadEnrollmentDetailsFromCache()
      expect(component.enrollmentDetails).toEqual({ a: 1 })
    })

    it('logs an error and keeps enrollmentDetails when the cache read fails', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation()
      mockIndexedDbService.getEnrollmentDetails.mockRejectedValue(new Error('fail'))
      const component = createComponent({})
      const before = component.enrollmentDetails
      await component.loadEnrollmentDetailsFromCache()
      expect(component.enrollmentDetails).toBe(before)
      expect(consoleSpy).toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------
  // ngOnChanges
  // ---------------------------------------------------------------------
  describe('ngOnChanges', () => {
    it('sets veifiedKarmayogi true when profileStatus is VERIFIED', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'a', nlp: '', searchCategory: '' }
      await component.ngOnChanges({
        searchQuery: { currentValue: { query: 'a', searchCategory: '' }, previousValue: { query: 'a', searchCategory: '' } },
      } as any)
      expect(component.veifiedKarmayogi).toBe(true)
    })

    it('sets veifiedKarmayogi false when profileStatus is not VERIFIED', async () => {
      mockConfigSvc.unMappedUser.profileDetails.profileStatus = 'PENDING'
      const component = createComponent({})
      component.searchQuery = { query: 'a', nlp: '', searchCategory: '' }
      await component.ngOnChanges({
        searchQuery: { currentValue: { query: 'a', searchCategory: '' }, previousValue: { query: 'a', searchCategory: '' } },
      } as any)
      expect(component.veifiedKarmayogi).toBe(false)
    })

    it('resets pagination to page 1 when the search category changes', async () => {
      jest.useFakeTimers()
      const component = createComponent({})
      component.initialPaginationPage = 4
      component.searchQuery = { query: 'a', nlp: '', searchCategory: 'Event' }
      const promise = component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'a', searchCategory: 'Event' },
          previousValue: { query: 'a', searchCategory: 'Course' },
        },
      } as any)
      expect(component.initialPaginationPage).toBe(2)
      jest.runAllTimers()
      await promise
      expect(component.initialPaginationPage).toBe(1)
    })

    it('handles the paramFilters change branch', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'a', nlp: '', searchCategory: '' }
      await component.ngOnChanges({
        paramFilters: { currentValue: [{ subType: ['cat1'] }] },
      } as any)

      expect(component.seeAllResult).toBe(SearchCategory.Courses)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(component.sideNavBarOpened).toBe(false)
      expect(component.searchContentLoader).toBe(false)
      expect(component.filtersChipFromLearn).toEqual(['cat1'])
    })

    describe('when paramFilters has no usable value', () => {
      const unchangedQuery: any = {
        currentValue: { query: 'same', searchCategory: '' },
        previousValue: { query: 'same', searchCategory: '' },
      }

      const createDirtyComponent = (): any => {
        const component = createComponent({})
        component.searchQuery = { query: 'same', nlp: '', searchCategory: '' }
        component.filtersChipFromLearn = ['cat1']
        component.sideNavBarOpened = false
        component.searchRequestCourse.request.filters.courseCategory = ['cat1']
        return component
      }

      const expectFiltersReset = (component: any) => {
        expect(component.filtersChipFromLearn).toEqual([])
        expect(component.sideNavBarOpened).toBe(true)
        expect(component.searchRequestCourse.request.filters.courseCategory).toEqual([])
        expect(mockSearchV3Service.searchCoursesv5).not.toHaveBeenCalled()
      }

      it('resets the chip, side nav and courseCategory filter when paramFilters is an empty array', async () => {
        const component = createDirtyComponent()
        await component.ngOnChanges({
          paramFilters: { currentValue: [] },
          searchQuery: unchangedQuery,
        } as any)
        expectFiltersReset(component)
      })

      it('resets the chip, side nav and courseCategory filter when paramFilters is not part of the changes', async () => {
        const component = createDirtyComponent()
        await component.ngOnChanges({ searchQuery: unchangedQuery } as any)
        expectFiltersReset(component)
      })

      it('resets the chip, side nav and courseCategory filter when paramFilters currentValue is null', async () => {
        const component = createDirtyComponent()
        await component.ngOnChanges({
          paramFilters: { currentValue: null },
          searchQuery: unchangedQuery,
        } as any)
        expectFiltersReset(component)
      })

      it('continues into the search flow after resetting when the query changed', async () => {
        const component = createDirtyComponent()
        await component.ngOnChanges({
          paramFilters: { currentValue: [] },
          searchQuery: {
            currentValue: { query: 'new', searchCategory: SearchCategory.Courses },
            previousValue: { query: 'old', searchCategory: '' },
          },
        } as any)
        expect(component.filtersChipFromLearn).toEqual([])
        expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
        expect(component.seeAllResult).toBe(SearchCategory.Courses)
      })
    })

    it('does nothing when the searchQuery query and category are unchanged', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'same', nlp: '', searchCategory: '' }
      await component.ngOnChanges({
        searchQuery: { currentValue: { query: 'same', searchCategory: '' }, previousValue: { query: 'same', searchCategory: '' } },
      } as any)
      expect(mockSearchV3Service.searchCoursesv5).not.toHaveBeenCalled()
    })

    it('calls seeAllResults when searchCategory is provided', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'new', nlp: '', searchCategory: SearchCategory.Courses }
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: SearchCategory.Courses },
          previousValue: { query: 'old', searchCategory: '' },
        },
      } as any)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(component.seeAllResult).toBe(SearchCategory.Courses)
    })

    it('calls each enabled category search when no searchCategory is provided', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'new', nlp: '', searchCategory: '' }
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: '' },
          previousValue: { query: 'old', searchCategory: '' },
        },
      } as any)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
      expect(mockSearchV3Service.searchConnections).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCommunity).toHaveBeenCalled()
      expect(mockSearchV3Service.searchResource).toHaveBeenCalled()
      expect(mockSearchV3Service.searchExternalContent).toHaveBeenCalled()
      expect(component.searchContentLoader).toBe(false)
    })

    it('skips disabled categories', async () => {
      mockConfigSvc.globalConfig.searchCategories = { [SearchCategory.Courses]: false }
      const component = createComponent({})
      component.searchQuery = { query: 'new', nlp: '', searchCategory: '' }
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: '' },
          previousValue: { query: 'old', searchCategory: '' },
        },
      } as any)
      expect(mockSearchV3Service.searchCoursesv5).not.toHaveBeenCalled()
    })

    it('opens the filters panel when filtersPanel change is "show"', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'new', nlp: '', searchCategory: '' }
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: '' },
          previousValue: { query: 'old', searchCategory: '' },
        },
        filtersPanel: { currentValue: 'show' },
      } as any)
      expect(component.sideNavBarOpened).toBe(true)
      expect(component.filtersChipFromLearn).toEqual([])
    })

    it('does not reset search params when isExploreContentTab is true', async () => {
      const component = createComponent({ tab: 'explore' })
      component.searchQuery = { query: 'new', nlp: '', searchCategory: '' }
      component.courseSearchResults = [{ a: 1 }]
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: '' },
          previousValue: { query: 'old', searchCategory: '' },
        },
      } as any)
      // resetAllSearchParams would have cleared combinedFacets to []; explore tab skips that reset
      expect(component.isExploreContentTab).toBe(true)
    })

    // Phase 2: multi-category search (searchCategories.length > 1)
    it('searches only the selected categories when searchCategories has more than one entry', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'new', nlp: '', searchCategory: SearchCategory.Courses }
      component.searchCategories = [SearchCategory.Courses, SearchCategory.Events]
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: SearchCategory.Courses },
          previousValue: { query: 'old', searchCategory: '' },
        },
        searchCategories: { currentValue: [SearchCategory.Courses, SearchCategory.Events], previousValue: [] },
      } as any)

      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
      expect(mockSearchV3Service.searchConnections).not.toHaveBeenCalled()
      expect(mockSearchV3Service.searchCommunity).not.toHaveBeenCalled()
      expect(mockSearchV3Service.searchResource).not.toHaveBeenCalled()
      expect(mockSearchV3Service.searchExternalContent).not.toHaveBeenCalled()
      // Reuses the existing "all categories" section layout (headers + See All Results per
      // section), not the single-category full "see all" pagination view
      expect(component.seeAllResult).toBe('')
      expect(component.searchContentLoader).toBe(false)
    })

    it('re-searches when only searchCategories changes even if the first entry stays the same', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'new', nlp: '', searchCategory: SearchCategory.Courses }
      component.searchCategories = [SearchCategory.Courses, SearchCategory.Events]
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: SearchCategory.Courses },
          previousValue: { query: 'new', searchCategory: SearchCategory.Courses },
        },
        searchCategories: {
          currentValue: [SearchCategory.Courses, SearchCategory.Events],
          previousValue: [SearchCategory.Courses],
        },
      } as any)

      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
    })

    it('respects a category disabled by global config inside a multi-category selection', async () => {
      mockConfigSvc.globalConfig.searchCategories = { [SearchCategory.Events]: false }
      const component = createComponent({})
      component.searchQuery = { query: 'new', nlp: '', searchCategory: SearchCategory.Courses }
      component.searchCategories = [SearchCategory.Courses, SearchCategory.Events]
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: SearchCategory.Courses },
          previousValue: { query: 'old', searchCategory: '' },
        },
        searchCategories: { currentValue: [SearchCategory.Courses, SearchCategory.Events], previousValue: [] },
      } as any)

      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCoursesv4).not.toHaveBeenCalled()
    })

    it('uses the existing single-category seeAllResults path when only one category is selected', async () => {
      const component = createComponent({})
      component.searchQuery = { query: 'new', nlp: '', searchCategory: SearchCategory.Courses }
      component.searchCategories = [SearchCategory.Courses]
      await component.ngOnChanges({
        searchQuery: {
          currentValue: { query: 'new', searchCategory: SearchCategory.Courses },
          previousValue: { query: 'old', searchCategory: '' },
        },
        searchCategories: { currentValue: [SearchCategory.Courses], previousValue: [] },
      } as any)

      expect(component.seeAllResult).toBe(SearchCategory.Courses)
    })
  })

  // ---------------------------------------------------------------------
  // isMultiCategorySearch / searchEnabledCategories
  // ---------------------------------------------------------------------
  describe('isMultiCategorySearch', () => {
    it('is false for zero or one selected category', () => {
      const component = createComponent({})
      component.searchCategories = []
      expect(component.isMultiCategorySearch).toBe(false)
      component.searchCategories = [SearchCategory.Courses]
      expect(component.isMultiCategorySearch).toBe(false)
    })

    it('is true for more than one selected category', () => {
      const component = createComponent({})
      component.searchCategories = [SearchCategory.Courses, SearchCategory.Events]
      expect(component.isMultiCategorySearch).toBe(true)
    })
  })

  describe('searchEnabledCategories', () => {
    it('searches every enabled category when no restriction is given', async () => {
      const component = createComponent({})
      component.statedata = { param: 'q', path: 'Search' }
      await component.searchEnabledCategories()

      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
      expect(mockSearchV3Service.searchConnections).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCommunity).toHaveBeenCalled()
      expect(mockSearchV3Service.searchResource).toHaveBeenCalled()
      expect(mockSearchV3Service.searchExternalContent).toHaveBeenCalled()
      expect(component.searchContentLoader).toBe(false)
    })

    it('restricts search to the given categories', async () => {
      const component = createComponent({})
      component.statedata = { param: 'q', path: 'Search' }
      await component.searchEnabledCategories([SearchCategory.Resources])

      expect(mockSearchV3Service.searchResource).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCoursesv5).not.toHaveBeenCalled()
      expect(mockSearchV3Service.searchConnections).not.toHaveBeenCalled()
    })
  })

  describe('zeroResultCategories', () => {
    it('trackZeroResult adds the label once when the count is 0', () => {
      const component = createComponent({})
      component.trackZeroResult('peoples', 0)
      component.trackZeroResult('peoples', 0)
      expect(component.zeroResultCategories).toEqual(['People'])
    })

    it('trackZeroResult removes the label when results exist', () => {
      const component = createComponent({})
      component.trackZeroResult('resources', 0)
      component.trackZeroResult('resources', 5)
      expect(component.zeroResultCategories).toEqual([])
    })

    it('searchEnabledCategories collects every empty category', async () => {
      const component = createComponent({})
      component.statedata = { param: 'q', path: 'Search' }
      component.zeroResultCategories = ['stale']
      jest.spyOn(component, 'searchCourses').mockImplementation(async () => { component.courseSearchTotalCount = 4 })
      jest.spyOn(component, 'searchEvents').mockImplementation(async () => { component.eventSearchTotalCount = 0 })
      jest.spyOn(component, 'searchPeople').mockImplementation(async () => { component.peopleSearchTotalCount = 0 })
      jest.spyOn(component, 'searchcommunities').mockImplementation(async () => { component.communitiesSearchTotalCount = 2 })
      jest.spyOn(component, 'searchResources').mockImplementation(async () => { component.resourcesSearchTotalCount = 0 })
      jest.spyOn(component, 'searchExternalContents').mockImplementation(async () => { component.externalSearchTotalCount = 0 })
      await component.searchEnabledCategories()
      expect(component.zeroResultCategories).toEqual(['stale', 'Events', 'People', 'Amrit Gyaan Kosh', 'Marketplace'])
    })

    it('stores how many categories were searched', async () => {
      const component = createComponent({})
      component.statedata = { param: 'q', path: 'Search' }
      await component.searchEnabledCategories()
      expect(component.searchedCategoriesCount).toBe(6)
      await component.searchEnabledCategories([SearchCategory.Resources, SearchCategory.Events])
      expect(component.searchedCategoriesCount).toBe(2)
    })

    it('trackSingleCategoryResult marks an empty single category', () => {
      const component = createComponent({})
      component.peopleSearchTotalCount = 0
      component.trackSingleCategoryResult(SearchCategory.People)
      expect(component.searchedCategoriesCount).toBe(1)
      expect(component.zeroResultCategories).toEqual(['People'])
    })

    it('trackSingleCategoryResult clears state when the category has results', () => {
      const component = createComponent({})
      component.zeroResultCategories = ['People']
      component.courseSearchTotalCount = 5
      component.trackSingleCategoryResult(SearchCategory.CaseStudy)
      expect(component.searchedCategoriesCount).toBe(1)
      expect(component.zeroResultCategories).toEqual([])
    })

    it('trackSingleCategoryResult ignores unknown categories', () => {
      const component = createComponent({})
      component.trackSingleCategoryResult('unknown')
      expect(component.searchedCategoriesCount).toBe(0)
      expect(component.zeroResultCategories).toEqual([])
    })

    it('seeAllResults updates the zero-result state', async () => {
      const component = createComponent({})
      component.statedata = { param: 'q', path: 'Search' }
      jest.spyOn(component, 'searchResources').mockImplementation(async () => { component.resourcesSearchTotalCount = 0 })
      await component.seeAllResults(SearchCategory.Resources)
      expect(component.searchedCategoriesCount).toBe(1)
      expect(component.zeroResultCategories).toEqual(['Amrit Gyaan Kosh'])
    })

    it('does not track categories that were not searched', async () => {
      const component = createComponent({})
      component.statedata = { param: 'q', path: 'Search' }
      jest.spyOn(component, 'searchResources').mockImplementation(async () => { component.resourcesSearchTotalCount = 0 })
      await component.searchEnabledCategories([SearchCategory.Resources])
      expect(component.zeroResultCategories).toEqual(['Amrit Gyaan Kosh'])
    })

    it('resetAllSearchParams clears zeroResultCategories', () => {
      const component = createComponent({})
      component.zeroResultCategories = ['People']
      component.searchedCategoriesCount = 3
      component.resetAllSearchParams()
      expect(component.zeroResultCategories).toEqual([])
      expect(component.searchedCategoriesCount).toBe(0)
    })
  })

  // ---------------------------------------------------------------------
  // getName
  // ---------------------------------------------------------------------
  describe('getName', () => {
    it('returns firstName when present', () => {
      const component = createComponent({})
      expect(component.getName({ firstName: 'John' })).toBe('John')
    })

    it('falls back to firstname when firstName is absent', () => {
      const component = createComponent({})
      expect(component.getName({ firstname: 'jane' })).toBe('jane')
    })
  })

  // ---------------------------------------------------------------------
  // applyTelemetry / raiseTelemetry
  // ---------------------------------------------------------------------
  describe('applyTelemetry / raiseTelemetry', () => {
    it('raises interact telemetry when content is present', () => {
      const component = createComponent({})
      component.applyTelemetry({ identifier: 'c1', contentType: 'Course', version: 2 }, 0)
      expect(mockEvents.raiseInteractTelemetry).toHaveBeenCalled()
    })

    it('does nothing when content is falsy', () => {
      const component = createComponent({})
      component.raiseTelemetry(null, 0)
      expect(mockEvents.raiseInteractTelemetry).not.toHaveBeenCalled()
    })

    it('records the clicked event as the search journey content on global search', () => {
      const component = createComponent({})
      component.isGlobalSearch.set(true)
      component.applyTelemetry({ identifier: 'event-1' }, 2, component.resultCardCategory.Events)
      expect(mockSearchJourneySvc.setClickedContent).toHaveBeenCalledWith('event-1')
      expect(mockEvents.raiseInteractTelemetry).toHaveBeenCalledWith(
        expect.objectContaining({
          subType: 'search-result-card',
          id: 'event-1',
          extra: { section: 'events', position: 3 },
        }),
        expect.anything(),
        { module: 'Search' },
        [{ id: 'search-id', type: 'global-search' }],
      )
    })

    it.each([
      ['Courses', 'content'],
      ['Peoples', 'people'],
      ['Communities', 'communities'],
      ['Resources', 'resources'],
      ['ExternalContents', 'external-content'],
    ])('sends the %s result click as the %s section', (category, section) => {
      const component = createComponent({})
      component.isGlobalSearch.set(true)
      component.applyTelemetry({ identifier: 'c1' }, 0, (component.resultCardCategory as any)[category])
      expect(mockEvents.raiseInteractTelemetry).toHaveBeenCalledWith(
        expect.objectContaining({ subType: 'search-result-card', extra: { section, position: 1 } }),
        expect.anything(),
        { module: 'Search' },
        expect.any(Array),
      )
    })

    it('records external content by its contentId', () => {
      const component = createComponent({})
      component.isGlobalSearch.set(true)
      component.applyTelemetry({ contentId: 'ext-1' }, 0, component.resultCardCategory.ExternalContents)
      expect(mockSearchJourneySvc.setClickedContent).toHaveBeenCalledWith('ext-1')
    })

    it('records the clicked content as the search journey content outside global search (explore content)', () => {
      const component = createComponent({})
      component.isGlobalSearch.set(false)
      component.applyTelemetry({ identifier: 'c1' }, 0, component.resultCardCategory.Courses)
      expect(mockSearchJourneySvc.setClickedContent).toHaveBeenCalledWith('c1')
    })
  })

  // ---------------------------------------------------------------------
  // ngOnDestroy
  // ---------------------------------------------------------------------
  describe('ngOnDestroy', () => {
    it('unsubscribes the side nav subscription and clears the sort type', () => {
      const component = createComponent({})
      component.searchQuery = { query: 'a', nlp: '', searchCategory: '' }
      component.ngOnInit()
      const unsubscribeSpy = jest.fn()
      component.defaultSideNavBarOpenedSubscription.unsubscribe = unsubscribeSpy
      localStorage.setItem(SearchConstantLocalStorage.SortType, 'x')
      component.ngOnDestroy()
      expect(unsubscribeSpy).toHaveBeenCalled()
      expect(localStorage.getItem(SearchConstantLocalStorage.SortType)).toBeNull()
    })

    it('does not throw when there is no side nav subscription', () => {
      const component = createComponent({})
      expect(() => component.ngOnDestroy()).not.toThrow()
    })
  })

  // ---------------------------------------------------------------------
  // translateLabels / updateNoResultMessage / navigateTo
  // ---------------------------------------------------------------------
  describe('translateLabels', () => {
    it('delegates to langtranslations.translateLabel', () => {
      const component = createComponent({})
      const result = component.translateLabels('label1', 'type1')
      expect(mockLangtranslations.translateLabel).toHaveBeenCalledWith('label1', 'type1', '')
      expect(result).toBe('translated-label')
    })
  })

  describe('updateNoResultMessage', () => {
    it('sets noResultMessage from the translated text', () => {
      const component = createComponent({})
      component.updateNoResultMessage('term')
      expect(component.noResultMessage).toBe('No results found')
    })
  })

  describe('setIsGlobalSearch', () => {
    it('is true on the global search route', () => {
      mockRouter.url = '/app/globalsearch?q=java'
      const component = createComponent({})
      component.setIsGlobalSearch()
      expect(component.isGlobalSearch()).toBe(true)
    })

    it('is false on the global search route when tab=explore-content', () => {
      mockRouter.url = '/app/globalsearch?q=java&tab=explore-content'
      const component = createComponent({})
      component.setIsGlobalSearch()
      expect(component.isGlobalSearch()).toBe(false)
    })

    it('is false outside the global search route', () => {
      mockRouter.url = '/app/search/learn?q=java'
      const component = createComponent({})
      component.setIsGlobalSearch()
      expect(component.isGlobalSearch()).toBe(false)
    })
  })

  describe('navigateTo', () => {
    it('navigates to the given route', () => {
      const component = createComponent({})
      component.navigateTo('/app/home')
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/app/home'])
    })
  })

  describe('connectionUpdatePeopleCard', () => {
    it('fetches connection requests when event is connection-updated', () => {
      const component = createComponent({})
      component.connectionUpdatePeopleCard('connection-updated')
      expect(mockNetworkV2Service.fetchAllConnectionRequests).toHaveBeenCalled()
    })

    it('does nothing for other events', () => {
      const component = createComponent({})
      component.connectionUpdatePeopleCard('other')
      expect(mockNetworkV2Service.fetchAllConnectionRequests).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------
  // searchCourses - priority coverage
  // ---------------------------------------------------------------------
  describe('searchCourses', () => {
    it('replaces an empty courseCategory filter with the exclusion filter', async () => {
      const component = createComponent({})
      component.searchRequestCourse.request.filters.courseCategory = []
      await component.searchCourses()
      expect(component.searchRequestCourse.request.filters.courseCategory).toEqual({
        '!=': ['pre enrolment assessment', 'comprehensive assessment', 'Baseline Assessment', 'Endline Assessment'],
      })
    })

    it('dedupes facets before searching', async () => {
      const component = createComponent({})
      component.searchRequestCourse.request.facets = ['a', 'a', 'b']
      await component.searchCourses()
      expect(component.searchRequestCourse.request.facets).toEqual(['a', 'b'])
    })

    it('enriches content and sets courseSearchResults to the enriched array', async () => {
      mockSearchV3Service.searchCoursesv5.mockResolvedValue({
        result: { content: [{ identifier: 'c1' }, { identifier: 'c2' }], count: 2, facets: ['f1'] },
      })
      mockContentDictionarySvc.getContent = jest.fn((id: string) =>
        of({ identifier: id, name: `Course ${id}` }),
      )
      const component = createComponent({})
      await component.searchCourses()

      expect(mockContentDictionarySvc.getContent).toHaveBeenCalledWith('c1')
      expect(mockContentDictionarySvc.getContent).toHaveBeenCalledWith('c2')
      expect(component.courseSearchResults).toEqual([
        { identifier: 'c1', name: 'Course c1' },
        { identifier: 'c2', name: 'Course c2' },
      ])
      expect(component.courseSearchTotalCount).toBe(2)
      expect(component.coursesFacets).toEqual(['f1'])
      expect(component.combinedFacets).toEqual([['f1']])
    })

    it('filters out falsy identifiers before requesting content', async () => {
      mockSearchV3Service.searchCoursesv5.mockResolvedValue({
        result: { content: [{ identifier: 'c1' }, { identifier: null }], count: 1, facets: [] },
      })
      const component = createComponent({})
      await component.searchCourses()
      expect(mockContentDictionarySvc.getContent).toHaveBeenCalledTimes(1)
      expect(mockContentDictionarySvc.getContent).toHaveBeenCalledWith('c1')
    })

    it('filters out falsy enriched content', async () => {
      mockSearchV3Service.searchCoursesv5.mockResolvedValue({
        result: { content: [{ identifier: 'c1' }, { identifier: 'c2' }], count: 2, facets: [] },
      })
      mockContentDictionarySvc.getContent = jest.fn((id: string) =>
        id === 'c1' ? of(null) : of({ identifier: id }),
      )
      const component = createComponent({})
      await component.searchCourses()
      expect(component.courseSearchResults).toEqual([{ identifier: 'c2' }])
    })

    it('extracts formId from completionSurveyLink and applies survey completion status', async () => {
      mockSearchV3Service.searchCoursesv5.mockResolvedValue({
        result: { content: [{ identifier: 'c1' }], count: 1, facets: [] },
      })
      mockContentDictionarySvc.getContent = jest.fn(() =>
        of({ identifier: 'c1', completionSurveyLink: 'https://x/surveys/abc123' }),
      )
      mockSearchV3Service.getApplicationsById.mockReturnValue({
        toPromise: jest.fn().mockResolvedValue({ result: { response: [{ contextId: 'c1', submitted: true }] } }),
      })
      mockConfigSvc.instanceConfig.completionSurvey = { startDate: 1766428200000 }
      const component = createComponent({})
      component.enrollmentDetails = { c1: { completionPercentage: 100, completedOn: '2026-04-04 19:13:29.113000+0000' } }
      await component.searchCourses()

      expect(mockSearchV3Service.getApplicationsById).toHaveBeenCalledWith({
        userId: 'user-1',
        formContextList: [{ formId: 'abc123', contextId: 'c1' }],
      })
      expect(component.courseSearchResults[0].surveyCompletionStatus).toBe(true)
    })

    describe('completion survey start date check', () => {
      const setup = async (content: any, enrollment: any, startDate: any): Promise<any> => {
        mockSearchV3Service.searchCoursesv5.mockResolvedValue({
          result: { content: [{ identifier: 'c1' }], count: 1, facets: [] },
        })
        mockContentDictionarySvc.getContent = jest.fn(() => of({ identifier: 'c1', completionSurveyLink: 'https://x/surveys/abc123', ...content }))
        mockConfigSvc.instanceConfig.completionSurvey = { startDate }
        const component: any = createComponent({})
        component.enrollmentDetails = { c1: enrollment }
        await component.searchCourses()
        return component
      }

      it('requests survey status when completedOn is after the start date', async () => {
        await setup({}, { completionPercentage: 100, completedOn: '2026-04-04 19:13:29.113000+0000' }, 1766428200000)
        expect(mockSearchV3Service.getApplicationsById).toHaveBeenCalled()
      })

      it('skips survey status when completedOn is before the start date', async () => {
        await setup({}, { completionPercentage: 100, completedOn: '2025-01-01 10:00:00.000000+0000' }, 1766428200000)
        expect(mockSearchV3Service.getApplicationsById).not.toHaveBeenCalled()
      })

      it('skips survey status when completedOn is missing', async () => {
        await setup({}, { completionPercentage: 100 }, 1766428200000)
        expect(mockSearchV3Service.getApplicationsById).not.toHaveBeenCalled()
      })

      it('ignores completedOn on the content and only uses the enrollment details', async () => {
        await setup({ completedOn: '2026-04-04 19:13:29.113000+0000' }, { completionPercentage: 100 }, 1766428200000)
        expect(mockSearchV3Service.getApplicationsById).not.toHaveBeenCalled()
      })

      it('skips survey status when start date is not configured', async () => {
        await setup({}, { completionPercentage: 100, completedOn: '2026-04-04 19:13:29.113000+0000' }, undefined)
        expect(mockSearchV3Service.getApplicationsById).not.toHaveBeenCalled()
      })

      it('uses status 2 when completionPercentage is nil', async () => {
        await setup({}, { status: 2, completedOn: '2026-04-04 19:13:29.113000+0000' }, 1766428200000)
        expect(mockSearchV3Service.getApplicationsById).toHaveBeenCalled()
      })

      it('skips survey status when the course is not completed', async () => {
        await setup({}, { completionPercentage: 50, completedOn: '2026-04-04 19:13:29.113000+0000' }, 1766428200000)
        expect(mockSearchV3Service.getApplicationsById).not.toHaveBeenCalled()
      })

      it('skips survey status when the survey link has no form id', async () => {
        await setup(
          { completionSurveyLink: 'https://x/nosurvey' },
          { completionPercentage: 100, completedOn: '2026-04-04 19:13:29.113000+0000' },
          1766428200000,
        )
        expect(mockSearchV3Service.getApplicationsById).not.toHaveBeenCalled()
      })
    })

    it('does not call getApplicationsById when no content has a completionSurveyLink', async () => {
      mockSearchV3Service.searchCoursesv5.mockResolvedValue({
        result: { content: [{ identifier: 'c1' }], count: 1, facets: [] },
      })
      mockContentDictionarySvc.getContent = jest.fn(() => of({ identifier: 'c1' }))
      const component = createComponent({})
      await component.searchCourses()
      expect(mockSearchV3Service.getApplicationsById).not.toHaveBeenCalled()
    })

    it('resets results when result.result is missing entirely', async () => {
      mockSearchV3Service.searchCoursesv5.mockResolvedValue({})
      const component = createComponent({})
      await component.searchCourses()
      expect(component.courseSearchResults).toEqual([])
      expect(component.courseSearchTotalCount).toBe(0)
      expect(component.coursesFacets).toEqual([])
    })

    it('keeps facets from result.result even without content', async () => {
      mockSearchV3Service.searchCoursesv5.mockResolvedValue({ result: { facets: ['x'] } })
      const component = createComponent({})
      await component.searchCourses()
      expect(component.courseSearchResults).toEqual([])
      expect(component.coursesFacets).toEqual(['x'])
    })

    it('does not call getContent when content is an empty array', async () => {
      mockSearchV3Service.searchCoursesv5.mockResolvedValue({ result: { content: [], count: 0, facets: [] } })
      const component = createComponent({})
      await component.searchCourses()
      expect(mockContentDictionarySvc.getContent).not.toHaveBeenCalled()
      expect(component.courseSearchResults).toEqual([])
    })
  })

  // ---------------------------------------------------------------------
  // toEpochMs
  // ---------------------------------------------------------------------
  describe('toEpochMs', () => {
    it('converts the backend timestamp format to epoch milliseconds', () => {
      const component: any = createComponent({})
      expect(component.toEpochMs('2026-04-04 19:13:29.113000+0000')).toBe(Date.UTC(2026, 3, 4, 19, 13, 29, 113))
    })

    it('handles a non-zero timezone offset', () => {
      const component: any = createComponent({})
      expect(component.toEpochMs('2026-04-04 19:13:29.113000+0530')).toBe(Date.UTC(2026, 3, 4, 13, 43, 29, 113))
    })

    it('returns numbers unchanged', () => {
      const component: any = createComponent({})
      expect(component.toEpochMs(1766428200000)).toBe(1766428200000)
    })

    it('returns 0 for empty values', () => {
      const component: any = createComponent({})
      expect(component.toEpochMs(undefined)).toBe(0)
      expect(component.toEpochMs('')).toBe(0)
    })

    it('returns NaN for unparseable strings', () => {
      const component: any = createComponent({})
      expect(component.toEpochMs('not-a-date')).toBeNaN()
    })
  })

  // ---------------------------------------------------------------------
  // searchEvents
  // ---------------------------------------------------------------------
  describe('searchEvents', () => {
    it('sets events results when Event is present', async () => {
      mockSearchV3Service.searchCoursesv4.mockResolvedValue({ result: { Event: [{ identifier: 'e1' }], count: 1, facets: ['f'] } })
      const component = createComponent({})
      await component.searchEvents()
      expect(component.eventsSearchResults).toEqual([{ identifier: 'e1' }])
      expect(component.eventSearchTotalCount).toBe(1)
      expect(component.eventsFacets).toEqual(['f'])
    })

    it('resets events results when Event is absent', async () => {
      mockSearchV3Service.searchCoursesv4.mockResolvedValue({ result: {} })
      const component = createComponent({})
      await component.searchEvents()
      expect(component.eventsSearchResults).toEqual([])
      expect(component.eventSearchTotalCount).toBe(0)
    })
  })

  // ---------------------------------------------------------------------
  // searchPeople
  // ---------------------------------------------------------------------
  describe('searchPeople', () => {
    it('sets people results when content is present', async () => {
      mockSearchV3Service.searchConnections.mockResolvedValue({
        result: { response: { content: [{ id: 'p1' }], count: 1, facets: ['pf'] } },
      })
      const component = createComponent({})
      await component.searchPeople()
      expect(component.peoplesSearchResults).toEqual([{ id: 'p1' }])
      expect(component.peopleSearchTotalCount).toBe(1)
      expect(component.searchPeopleLoader).toBe(false)
    })

    it('resets people results when content is absent', async () => {
      mockSearchV3Service.searchConnections.mockResolvedValue({ result: {} })
      const component = createComponent({})
      await component.searchPeople()
      expect(component.peoplesSearchResults).toEqual([])
      expect(component.peopleSearchTotalCount).toBe(0)
    })
  })

  // ---------------------------------------------------------------------
  // searchResources
  // ---------------------------------------------------------------------
  describe('searchResources', () => {
    it('sets resources results when content is present', async () => {
      mockSearchV3Service.searchResource.mockResolvedValue({
        result: { content: [{ identifier: 'r1' }], count: 1, facets: ['rf'] },
      })
      const component = createComponent({})
      await component.searchResources()
      expect(component.resourcesSearchResults).toEqual([{ identifier: 'r1' }])
      expect(component.resourcesSearchTotalCount).toBe(1)
    })

    it('resets resources results when content is absent', async () => {
      mockSearchV3Service.searchResource.mockResolvedValue({ result: {} })
      const component = createComponent({})
      await component.searchResources()
      expect(component.resourcesSearchResults).toEqual([])
      expect(component.resourcesSearchTotalCount).toBe(0)
    })
  })

  // ---------------------------------------------------------------------
  // searchcommunities
  // ---------------------------------------------------------------------
  describe('searchcommunities', () => {
    it('sets communities results when data is present', async () => {
      mockSearchV3Service.searchCommunity.mockReturnValue(Promise.resolve({
        result: { search_results: { data: [{ id: 'c1' }], totalCount: 1, facets: { orgName: [{ value: 'Org', count: 1 }] } } },
      }))
      const component = createComponent({})
      await component.searchcommunities()
      expect(component.communitiesSearchResults).toEqual([{ id: 'c1' }])
      expect(component.communitiesSearchTotalCount).toBe(1)
      expect(component.communitiesFacets).toEqual([{ name: 'orgName', values: [{ name: 'Org', count: 1 }] }])
    })

    it('resets communities results when data is empty', async () => {
      mockSearchV3Service.searchCommunity.mockReturnValue(Promise.resolve(defaultCommunityResult))
      const component = createComponent({})
      await component.searchcommunities()
      expect(component.communitiesSearchResults).toEqual([])
      expect(component.communitiesSearchTotalCount).toBe(0)
    })

    it('falls back to an empty result when the search call rejects', async () => {
      mockSearchV3Service.searchCommunity.mockReturnValue(Promise.reject(new Error('fail')))
      const component = createComponent({})
      await component.searchcommunities()
      expect(component.communitiesSearchResults).toEqual([])
      expect(component.communitiesSearchTotalCount).toBe(0)
    })
  })

  // ---------------------------------------------------------------------
  // searchExternalContents
  // ---------------------------------------------------------------------
  describe('searchExternalContents', () => {
    it('sets external results when data is present', async () => {
      mockSearchV3Service.searchExternalContent.mockReturnValue(Promise.resolve({
        data: [{ id: 'ex1' }], totalCount: 1, facets: { topic: [{ value: 'T', count: 1 }] },
      }))
      const component = createComponent({})
      await component.searchExternalContents()
      expect(component.externalSearchResults).toEqual([{ id: 'ex1' }])
      expect(component.externalSearchTotalCount).toBe(1)
    })

    it('resets external results when data is empty', async () => {
      mockSearchV3Service.searchExternalContent.mockReturnValue(Promise.resolve(defaultExternalResult))
      const component = createComponent({})
      await component.searchExternalContents()
      expect(component.externalSearchResults).toEqual([])
      expect(component.externalSearchTotalCount).toBe(0)
    })

    it('falls back to an empty result when the search call rejects', async () => {
      mockSearchV3Service.searchExternalContent.mockReturnValue(Promise.reject(new Error('fail')))
      const component = createComponent({})
      await component.searchExternalContents()
      expect(component.externalSearchResults).toEqual([])
      expect(component.externalSearchTotalCount).toBe(0)
    })
  })

  // ---------------------------------------------------------------------
  // getCompetencyHierichy
  // ---------------------------------------------------------------------
  describe('getCompetencyHierichy', () => {
    const facetResult = {
      result: {
        count: 5,
        facets: [
          { name: 'v4.compTheme', values: [{ name: 'Theme1', count: 1 }] },
          { name: 'v4.compSubTheme', values: [{ value: 'SubTheme1', count: 2 }] },
        ],
      },
    }

    it('builds competencyFactet for Courses without filterFlag', async () => {
      mockSearchV3Service.searchCoursesv4.mockResolvedValue(facetResult)
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Courses
      await component.getCompetencyHierichy()
      expect(component.competencyFactet.length).toBeGreaterThan(0)
    })

    it('builds competencyFactet for Courses with filterFlag', async () => {
      mockSearchV3Service.searchCoursesv4.mockResolvedValue(facetResult)
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Courses
      await component.getCompetencyHierichy(true)
      expect(component.competencyFactet.length).toBeGreaterThan(0)
    })

    it('builds competencyFactet for Events', async () => {
      mockSearchV3Service.searchCoursesv4.mockResolvedValue(facetResult)
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Events
      await component.getCompetencyHierichy()
      expect(component.competencyFactet.length).toBeGreaterThan(0)
    })

    it('builds competencyFactet for CaseStudy', async () => {
      mockSearchV3Service.searchCoursesv4.mockResolvedValue(facetResult)
      const component = createComponent({})
      component.seeAllResult = SearchCategory.CaseStudy
      await component.getCompetencyHierichy()
      expect(component.competencyFactet.length).toBeGreaterThan(0)
    })

    it('builds competencyFactet for Communities', async () => {
      mockSearchV3Service.searchCommunity.mockReturnValue(Promise.resolve({
        result: {
          search_results: {
            totalCount: 3,
            facets: {
              'v4.compTheme': [{ value: 'a', count: 1 }],
              'v4.compSubTheme': [],
            },
          },
        },
      }))
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Communities
      await component.getCompetencyHierichy()
      expect(component.competencyFactet.length).toBeGreaterThan(0)
    })

    it('skips entries with no matching theme/subTheme facets', async () => {
      mockSearchV3Service.searchCoursesv4.mockResolvedValue({ result: { count: 0, facets: [] } })
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Events
      await component.getCompetencyHierichy()
      expect(component.competencyFactet).toEqual([])
    })
  })

  // ---------------------------------------------------------------------
  // processCommunityFacets
  // ---------------------------------------------------------------------
  describe('processCommunityFacets', () => {
    it('maps facet records into name/value arrays', () => {
      const component = createComponent({})
      const result = component.processCommunityFacets({ orgName: [{ value: 'Org1', count: 2 }] })
      expect(result).toEqual([{ name: 'orgName', values: [{ name: 'Org1', count: 2 }] }])
    })
  })

  // ---------------------------------------------------------------------
  // isCategoryEnabled
  // ---------------------------------------------------------------------
  describe('isCategoryEnabled', () => {
    it('returns true when there is no searchCategories config', () => {
      mockConfigSvc.globalConfig = undefined
      const component = createComponent({})
      expect(component.isCategoryEnabled(SearchCategory.Courses)).toBe(true)
    })

    it('returns false when a category is explicitly disabled', () => {
      mockConfigSvc.globalConfig.searchCategories = { [SearchCategory.Courses]: false }
      const component = createComponent({})
      expect(component.isCategoryEnabled(SearchCategory.Courses)).toBe(false)
    })

    it('returns true when the category key is absent from the config', () => {
      mockConfigSvc.globalConfig.searchCategories = {}
      const component = createComponent({})
      expect(component.isCategoryEnabled(SearchCategory.Events)).toBe(true)
    })
  })

  // ---------------------------------------------------------------------
  // deleteFilterKeys
  // ---------------------------------------------------------------------
  describe('deleteFilterKeys', () => {
    it('removes empty filter keys from all search requests', () => {
      const component = createComponent({})
      component.searchRequestCourse.request.filters.language = []
      component.searchRequestCourse.request.filters.avgRating = {}
      component.searchRequestCommunities.filterCriteriaMap.orgName = []
      component.searchRequestPeoples.filters.rootOrgName = []
      component.searchRequestEvents.request.filters.sourceName = []
      component.searchRequestResources.request.filters[FacetType.sectorNameResource] = []
      component.searchRequestExternal.filterCriteriaMap[FacetType.topic] = []

      component.deleteFilterKeys()

      expect(component.searchRequestCourse.request.filters.language).toBeUndefined()
      expect(component.searchRequestCourse.request.filters.avgRating).toBeUndefined()
      expect(component.searchRequestCommunities.filterCriteriaMap.orgName).toBeUndefined()
      expect(component.searchRequestPeoples.filters.rootOrgName).toBeUndefined()
      expect(component.searchRequestEvents.request.filters.sourceName).toBeUndefined()
      expect(component.searchRequestResources.request.filters[FacetType.sectorNameResource]).toBeUndefined()
      expect(component.searchRequestExternal.filterCriteriaMap[FacetType.topic]).toBeUndefined()
    })
  })

  // ---------------------------------------------------------------------
  // seeAllResults
  // ---------------------------------------------------------------------
  describe('seeAllResults', () => {
    it('returns early when the category is disabled', async () => {
      mockConfigSvc.globalConfig.searchCategories = { [SearchCategory.Courses]: false }
      const component = createComponent({})
      await component.seeAllResults(SearchCategory.Courses)
      expect(component.searchContentLoader).toBe(false)
      expect(mockSearchV3Service.searchCoursesv5).not.toHaveBeenCalled()
    })

    it('handles the Courses category', async () => {
      const component = createComponent({})
      await component.seeAllResults(SearchCategory.Courses)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(component.seeAllResult).toBe(SearchCategory.Courses)
    })

    it('handles the CaseStudy category', async () => {
      const component = createComponent({})
      await component.seeAllResults(SearchCategory.CaseStudy)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(component.searchRequestCourse.request.filters.courseCategory).toEqual(['Case Study'])
    })

    it('handles the Events category', async () => {
      const component = createComponent({})
      // processTypeOfEventsFilter() is fired-and-forgotten (not awaited) by seeAllResults, so
      // await its own promise too before asserting on typesOfEventsFilters, its result.
      const typesOfEventsSpy = jest.spyOn(component, 'processTypeOfEventsFilter')
      await component.seeAllResults(SearchCategory.Events)
      await typesOfEventsSpy.mock.results[0].value
      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
      expect(component.typesOfEventsFilters).toBeDefined()
    })

    it('handles the People category', async () => {
      const component = createComponent({})
      await component.seeAllResults(SearchCategory.People)
      expect(mockSearchV3Service.searchConnections).toHaveBeenCalled()
    })

    it('populates combinedFacets for the People category when facets are returned', async () => {
      mockSearchV3Service.searchConnections.mockResolvedValue({
        result: { response: { content: [{ id: 1 }], count: 1, facets: [{ name: 'rootOrgName', values: [] }] } },
      })
      const component = createComponent({})
      await component.seeAllResults(SearchCategory.People)
      expect(component.combinedFacets).toEqual([[{ name: 'rootOrgName', values: [] }]])
    })

    it('handles the Communities category', async () => {
      const component = createComponent({})
      await component.seeAllResults(SearchCategory.Communities)
      expect(mockSearchV3Service.searchCommunity).toHaveBeenCalled()
    })

    it('handles the Resources category', async () => {
      const component = createComponent({})
      await component.seeAllResults(SearchCategory.Resources)
      expect(mockSearchV3Service.searchResource).toHaveBeenCalled()
    })

    it('handles the ExternalContents category', async () => {
      const component = createComponent({})
      await component.seeAllResults(SearchCategory.ExternalContents)
      expect(mockSearchV3Service.searchExternalContent).toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------
  // resetAllSearchParams
  // ---------------------------------------------------------------------
  describe('resetAllSearchParams', () => {
    it('resets all search state', () => {
      const component = createComponent({})
      component.courseSearchResults = [{ a: 1 }]
      component.courseSearchTotalCount = 5
      component.seeAllResult = SearchCategory.Courses
      component.resetAllSearchParams()
      expect(component.courseSearchResults).toEqual([])
      expect(component.courseSearchTotalCount).toBe(0)
      expect(component.seeAllResult).toBe('')
      expect(component.combinedFacets).toEqual([])
    })
  })

  // ---------------------------------------------------------------------
  // onPageChange
  // ---------------------------------------------------------------------
  describe('onPageChange', () => {
    const event = { currentPage: 2, previousPage: 1, limit: 10 }

    it('paginates Courses', async () => {
      const component = createComponent({})
      const scrollSpy = jest.spyOn(window, 'scrollTo').mockImplementation()
      component.seeAllResult = SearchCategory.Courses
      await component.onPageChange(event)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(scrollSpy).toHaveBeenCalled()
    })

    it('starts a new search journey before fetching the next page', async () => {
      const component = createComponent({})
      jest.spyOn(window, 'scrollTo').mockImplementation()
      component.seeAllResult = SearchCategory.Courses
      mockSearchV3Service.searchCoursesv5.mockImplementation(() => {
        expect(mockSearchJourneySvc.startJourney).toHaveBeenCalledTimes(1)
        return Promise.resolve(defaultCourseResult)
      })
      await component.onPageChange(event)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
    })

    it('paginates Events', async () => {
      const component = createComponent({})
      jest.spyOn(window, 'scrollTo').mockImplementation()
      component.seeAllResult = SearchCategory.Events
      await component.onPageChange(event)
      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
    })

    it('paginates People', async () => {
      const component = createComponent({})
      jest.spyOn(window, 'scrollTo').mockImplementation()
      component.seeAllResult = SearchCategory.People
      await component.onPageChange(event)
      expect(mockSearchV3Service.searchConnections).toHaveBeenCalled()
    })

    it('paginates Resources', async () => {
      const component = createComponent({})
      jest.spyOn(window, 'scrollTo').mockImplementation()
      component.seeAllResult = SearchCategory.Resources
      await component.onPageChange(event)
      expect(mockSearchV3Service.searchResource).toHaveBeenCalled()
    })

    it('paginates ExternalContents', async () => {
      const component = createComponent({})
      jest.spyOn(window, 'scrollTo').mockImplementation()
      component.seeAllResult = SearchCategory.ExternalContents
      await component.onPageChange(event)
      expect(mockSearchV3Service.searchExternalContent).toHaveBeenCalled()
    })

    it('paginates Communities', async () => {
      const component = createComponent({})
      jest.spyOn(window, 'scrollTo').mockImplementation()
      component.seeAllResult = SearchCategory.Communities
      await component.onPageChange(event)
      expect(mockSearchV3Service.searchCommunity).toHaveBeenCalled()
    })

    it('keeps the selected page and page size in sync with the pagination', async () => {
      const component = createComponent({})
      jest.spyOn(window, 'scrollTo').mockImplementation()
      component.seeAllResult = SearchCategory.Courses
      await component.onPageChange({ currentPage: 3, previousPage: 2, limit: 20 })
      expect(component.initialPaginationPage).toBe(3)
      expect(component.initialPaginationSize).toBe(20)
      expect(component.searchRequestCourse.request.offset).toBe(40)
      expect(component.searchRequestCourse.request.limit).toBe(20)
    })
  })

  // ---------------------------------------------------------------------
  // onChangeSortSearch
  // ---------------------------------------------------------------------
  describe('onChangeSortSearch', () => {
    it('handles MostRelevent with no active category', async () => {
      jest.useFakeTimers()
      const component = createComponent({})
      const promise = component.onChangeSortSearch(SortType.MostRelevent)
      jest.runAllTimers()
      await promise
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(localStorage.getItem(SearchConstantLocalStorage.SortType)).toBe(SortType.MostRelevent)
    })

    it('handles RecentlyAdded for Courses', async () => {
      jest.useFakeTimers()
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Courses
      const promise = component.onChangeSortSearch(SortType.RecentlyAdded)
      jest.runAllTimers()
      await promise
      expect(component.searchRequestCourse.request.sort_by.createdOn).toBe('desc')
    })

    it('handles HighestRated for Events', async () => {
      jest.useFakeTimers()
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Events
      const promise = component.onChangeSortSearch(SortType.HighestRated)
      jest.runAllTimers()
      await promise
      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
    })

    it('handles Ascending for People', async () => {
      jest.useFakeTimers()
      const component = createComponent({})
      const promise = component.onChangeSortSearch(SortType.Ascending)
      jest.runAllTimers()
      await promise
      expect(component.searchRequestPeoples.sort_by.firstName).toBe(SortType.Ascending)
    })

    it('handles Descending for People', async () => {
      jest.useFakeTimers()
      const component = createComponent({})
      const promise = component.onChangeSortSearch(SortType.Descending)
      jest.runAllTimers()
      await promise
      expect(component.searchRequestPeoples.sort_by.firstName).toBe(SortType.Descending)
    })

    it('handles AtoZ for Resources', async () => {
      jest.useFakeTimers()
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Resources
      const promise = component.onChangeSortSearch(SortType.AtoZ)
      jest.runAllTimers()
      await promise
      expect(mockSearchV3Service.searchResource).toHaveBeenCalled()
    })

    it('handles ZtoA for ExternalContents', async () => {
      jest.useFakeTimers()
      const component = createComponent({})
      component.seeAllResult = SearchCategory.ExternalContents
      const promise = component.onChangeSortSearch(SortType.ZtoA)
      jest.runAllTimers()
      await promise
      expect(mockSearchV3Service.searchExternalContent).toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------
  // getFetchIgotSpecializationPrograms
  // ---------------------------------------------------------------------
  describe('getFetchIgotSpecializationPrograms', () => {
    it('sets igotSpecializationPrograms on success', () => {
      mockSearchV3Service.microCredentialsSearch.mockReturnValue(of({ result: { content: [{ id: 1 }] } }))
      const component = createComponent({})
      component.getFetchIgotSpecializationPrograms()
      expect(component.igotSpecializationPrograms).toEqual([{ id: 1 }])
    })

    it('logs an error when the call fails', () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation()
      mockSearchV3Service.microCredentialsSearch.mockReturnValue(throwError(() => new Error('fail')))
      const component = createComponent({})
      component.getFetchIgotSpecializationPrograms()
      expect(consoleSpy).toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------
  // checkCourseEnrollmentAndCbpPlan
  // ---------------------------------------------------------------------
  describe('checkCourseEnrollmentAndCbpPlan', () => {
    it('stores enrollmentDetails in IndexedDB when a response is present', () => {
      mockEnrolementDictionarySvc.getEnrolementDictionary.mockReturnValue(of({ a: 1 }))
      const component = createComponent({})
      component.checkCourseEnrollmentAndCbpPlan()
      expect(mockIndexedDbService.setEnrollmentDetails).toHaveBeenCalledWith({ a: 1 })
    })

    it('does not touch IndexedDB when there is no response', () => {
      mockEnrolementDictionarySvc.getEnrolementDictionary.mockReturnValue(of(null))
      const component = createComponent({})
      component.checkCourseEnrollmentAndCbpPlan()
      expect(mockIndexedDbService.setEnrollmentDetails).not.toHaveBeenCalled()
    })

    it('logs an error when storing to IndexedDB fails', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation()
      mockEnrolementDictionarySvc.getEnrolementDictionary.mockReturnValue(of({ a: 1 }))
      mockIndexedDbService.setEnrollmentDetails.mockRejectedValue(new Error('fail'))
      const component = createComponent({})
      component.checkCourseEnrollmentAndCbpPlan()
      await Promise.resolve()
      await Promise.resolve()
      expect(consoleSpy).toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------
  // getAllConnectionRequests
  // ---------------------------------------------------------------------
  describe('getAllConnectionRequests', () => {
    it('marks matching people as requestSent', () => {
      mockNetworkV2Service.fetchAllConnectionRequests.mockReturnValue(of({ result: { data: [{ id: 'u1' }] } }))
      const component = createComponent({})
      component.peoplesSearchResults = [{ userId: 'u1' }, { userId: 'u2' }]
      component.getAllConnectionRequests()
      expect(component.peoplesSearchResults[0].requestSent).toBe(true)
      expect(component.peoplesSearchResults[1].requestSent).toBeUndefined()
    })

    it('does nothing when there are no people results', () => {
      mockNetworkV2Service.fetchAllConnectionRequests.mockReturnValue(of({ result: { data: [] } }))
      const component = createComponent({})
      component.peoplesSearchResults = []
      expect(() => component.getAllConnectionRequests()).not.toThrow()
    })
  })

  // ---------------------------------------------------------------------
  // scrollToTop
  // ---------------------------------------------------------------------
  describe('scrollToTop', () => {
    it('scrolls the window to the top', () => {
      const scrollSpy = jest.spyOn(window, 'scrollTo').mockImplementation()
      const component = createComponent({})
      component.scrollToTop()
      expect(scrollSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    })
  })

  // ---------------------------------------------------------------------
  // scrollToCategory (Phase 2's left-filter-click-to-scroll)
  // ---------------------------------------------------------------------
  describe('scrollToCategory', () => {
    it('scrolls the matching section into view when the element exists', () => {
      const getBoundingClientRect = jest.fn().mockReturnValue({ top: 0 })
      jest.spyOn(document, 'getElementById').mockReturnValue({ getBoundingClientRect } as any)
      const scrollToMock = jest.fn()
      window.scrollTo = scrollToMock as any
      const component = createComponent({})
      component.scrollToCategory(SearchCategory.Events)
      expect(document.getElementById).toHaveBeenCalledWith(SearchCategory.Events)
      expect(scrollToMock).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    })

    it('does nothing when no section with that id exists', () => {
      jest.spyOn(document, 'getElementById').mockReturnValue(null)
      const component = createComponent({})
      expect(() => component.scrollToCategory('unknown')).not.toThrow()
    })
  })

  // ---------------------------------------------------------------------
  // constructQueryParam
  // ---------------------------------------------------------------------
  describe('constructQueryParam', () => {
    it('emits query params including a trimmed q value', () => {
      mockActivated.snapshot = { queryParams: { q: '  hello  ', search: 'x' } }
      const component = createComponent({})
      const emitSpy = jest.spyOn(component.queryParamChange, 'emit')
      component.constructQueryParam('courses')
      expect(emitSpy).toHaveBeenCalledWith(expect.objectContaining({ q: 'hello', category: 'courses' }))
    })

    it('omits q when it is absent from the snapshot', () => {
      mockActivated.snapshot = { queryParams: {} }
      const component = createComponent({})
      const emitSpy = jest.spyOn(component.queryParamChange, 'emit')
      component.constructQueryParam('events')
      expect(emitSpy).toHaveBeenCalledWith(expect.objectContaining({ category: 'events', search: null }))
    })
  })

  // ---------------------------------------------------------------------
  // resetPagination
  // ---------------------------------------------------------------------
  describe('resetPagination', () => {
    it('sets the page to 2 then resets to 1 after the timer fires', () => {
      jest.useFakeTimers()
      const component = createComponent({})
      component.resetPagination()
      expect(component.initialPaginationPage).toBe(2)
      jest.runAllTimers()
      expect(component.initialPaginationPage).toBe(1)
    })
  })

  // ---------------------------------------------------------------------
  // processEventsResult
  // ---------------------------------------------------------------------
  describe('processEventsResult', () => {
    it('includes past events when the filter allows it', () => {
      const component = createComponent({})
      component.typesOfEventsFilters = ['past events']
      const events = [{ startDate: '2000-01-01', endDate: '2000-01-02', startTime: '00:00:00', endTime: '00:00:00' }]
      const result = component.processEventsResult(events)
      expect(result.length).toBe(1)
    })

    it('includes live events when the filter allows it', () => {
      const component = createComponent({})
      component.typesOfEventsFilters = ['live']
      const events: any[] = [{ startDate: '2000-01-01', endDate: '2099-01-01', startTime: '00:00:00', endTime: '00:00:00' }]
      const result = component.processEventsResult(events)
      expect(result.length).toBe(1)
      expect(events[0].showLive).toBe(true)
    })

    it('includes upcoming events when the filter allows it', () => {
      const component = createComponent({})
      component.typesOfEventsFilters = ['upcoming']
      const events = [{ startDate: '2099-01-01', endDate: '2099-01-02', startTime: '00:00:00', endTime: '00:00:00' }]
      const result = component.processEventsResult(events)
      expect(result.length).toBe(1)
    })

    it('excludes events whose type is not in the filter', () => {
      const component = createComponent({})
      component.typesOfEventsFilters = ['upcoming']
      const events = [{ startDate: '2000-01-01', endDate: '2000-01-02', startTime: '00:00:00', endTime: '00:00:00' }]
      const result = component.processEventsResult(events)
      expect(result.length).toBe(0)
    })

    it('skips events missing date/time fields', () => {
      const component = createComponent({})
      component.typesOfEventsFilters = ['past events', 'live', 'upcoming']
      const result = component.processEventsResult([{ startDate: '2000-01-01' }])
      expect(result.length).toBe(0)
    })
  })

  // ---------------------------------------------------------------------
  // removeFilterChip
  // ---------------------------------------------------------------------
  describe('removeFilterChip', () => {
    it('opens the side nav and calls seeAllResults when no chips remain', async () => {
      const component = createComponent({})
      component.filtersChipFromLearn = ['only-chip']
      await component.removeFilterChip('only-chip')
      expect(component.sideNavBarOpened).toBe(true)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
    })

    it('re-searches courses when chips remain', async () => {
      const component = createComponent({})
      component.filtersChipFromLearn = ['chip1', 'chip2']
      await component.removeFilterChip('chip1')
      expect(component.filtersChipFromLearn).toEqual(['chip2'])
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(component.searchContentLoader).toBe(false)
    })
  })

  // ---------------------------------------------------------------------
  // processTypeOfEventsFilter / resetEventsTypesRequest
  // ---------------------------------------------------------------------
  describe('processTypeOfEventsFilter', () => {
    it('builds counts for live, upcoming and past events', async () => {
      mockSearchV3Service.searchCoursesv4.mockResolvedValue({ result: { count: 4 } })
      const component = createComponent({})
      await component.processTypeOfEventsFilter()
      expect(component.typesOfEventsFilters.length).toBe(3)
      expect(component.typesOfEventsFilters[0].count).toBe(4)
    })
  })

  describe('resetEventsTypesRequest', () => {
    it('deletes epoch filters when present', () => {
      const component = createComponent({})
      component.searchRequestEvents.request.filters.startDateTimeInEpoch = { '<=': 1 }
      component.searchRequestEvents.request.filters.endDateTimeInEpoch = { '>=': 1 }
      component.resetEventsTypesRequest()
      expect(component.searchRequestEvents.request.filters.startDateTimeInEpoch).toBeUndefined()
      expect(component.searchRequestEvents.request.filters.endDateTimeInEpoch).toBeUndefined()
    })

    it('does nothing when the epoch filters are absent', () => {
      const component = createComponent({})
      expect(() => component.resetEventsTypesRequest()).not.toThrow()
    })
  })

  // ---------------------------------------------------------------------
  // applyFilterToCaategoryType
  // ---------------------------------------------------------------------
  describe('applyFilterToCaategoryType', () => {
    it('re-searches the active category when exactly one filter matches the query category', async () => {
      mockActivated.snapshot = { queryParams: { category: SearchCategory.Courses } }
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Courses
      component.applySelectedFilters = { courseCategory: ['x'] }
      await component.applyFilterToCaategoryType()
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
    })

    it('does nothing when more than one filter is selected', async () => {
      mockActivated.snapshot = { queryParams: { category: SearchCategory.Courses } }
      const component = createComponent({})
      component.seeAllResult = SearchCategory.Courses
      component.applySelectedFilters = { a: ['x'], b: ['y'] }
      await component.applyFilterToCaategoryType()
      expect(mockSearchV3Service.searchCoursesv5).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------
  // applySearchFilter - broad coverage
  // ---------------------------------------------------------------------
  describe('applySearchFilter', () => {
    it('applies MostRelevent sort for Courses', async () => {
      const component = createComponent({})
      component.searchSortFilter = SortType.MostRelevent
      component.seeAllResult = SearchCategory.Courses
      await component.applySearchFilter({ language: ['en'], organisation: ['org1'] })
      expect(component.searchRequestCourse.request.sort_by).toEqual({})
    })

    it('applies RecentlyAdded sort with no active category', async () => {
      const component = createComponent({})
      component.searchSortFilter = SortType.RecentlyAdded
      await component.applySearchFilter({ language: ['en'], organisation: ['org1'] })
      expect(component.searchRequestCourse.request.sort_by.createdOn).toBe('desc')
      expect(component.searchRequestEvents.request.sort_by.startDate).toBe('desc')
    })

    it('applies HighestRated sort for Events', async () => {
      const component = createComponent({})
      component.searchSortFilter = SortType.HighestRated
      component.seeAllResult = SearchCategory.Events
      await component.applySearchFilter({ language: ['en'], organisation: ['org1'] })
      expect(component.searchRequestEvents.request.sort_by.avgRating).toBe('desc')
    })

    it('applies Ascending/Descending sort for People', async () => {
      const component = createComponent({})
      component.searchSortFilter = SortType.Ascending
      await component.applySearchFilter({ language: ['en'], organisation: ['org1'] })
      expect(component.searchRequestPeoples.sort_by.firstName).toBe(SortType.Ascending)
    })

    it('applies AtoZ/ZtoA sort for Resources', async () => {
      const component = createComponent({})
      component.searchSortFilter = SortType.ZtoA
      component.seeAllResult = SearchCategory.Resources
      await component.applySearchFilter({ language: ['en'], organisation: ['org1'] })
      expect(component.searchRequestResources.request.sort_by.name).toBe(SortType.Descending)
    })

    it('applies the AvgRating filter using the minimum selected rating', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ [FacetType.AvgRating]: ['4.5 stars', '3 stars'], organisation: ['org1'] })
      expect(component.searchRequestCourse.request.filters.avgRating).toEqual({ '>=': '3' })
    })

    it('applies the Language filter', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ [FacetType.Language]: ['en'], organisation: ['org1'] })
      expect(component.searchRequestCourse.request.filters.language).toEqual(['en'])
    })

    it('applies competencyAreaNameKey filter across requests', async () => {
      const component = createComponent({})
      const key = component.competencyAreaNameKey
      await component.applySearchFilter({ [key]: ['Behavioural'], organisation: ['org1'] })
      expect(component.searchRequestCourse.request.filters[key]).toEqual(['Behavioural'])
      expect(component.compentencyKeyExist).toBe(true)
    })

    it('dispatches to searchEvents when the Events category key is selected', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ [SearchCategory.Events]: ['x'], organisation: ['org1'] })
      expect(component.seeAllResult).toBe(SearchCategory.Events)
      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
    })

    it('dispatches to searchResources when the Resources category key is selected', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ [SearchCategory.Resources]: ['x'], organisation: ['org1'] })
      expect(component.seeAllResult).toBe(SearchCategory.Resources)
      expect(mockSearchV3Service.searchResource).toHaveBeenCalled()
    })

    it('dispatches to searchPeople when the People category key is selected', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ [SearchCategory.People]: ['x'], organisation: ['org1'] })
      expect(component.seeAllResult).toBe(SearchCategory.People)
      expect(mockSearchV3Service.searchConnections).toHaveBeenCalled()
    })

    it('dispatches to searchcommunities when the Communities category key is selected', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ [SearchCategory.Communities]: ['x'], organisation: ['org1'] })
      expect(component.seeAllResult).toBe(SearchCategory.Communities)
      expect(mockSearchV3Service.searchCommunity).toHaveBeenCalled()
    })

    it('dispatches to searchExternalContents when the ExternalContents category key is selected', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ [SearchCategory.ExternalContents]: ['x'], organisation: ['org1'] })
      expect(component.seeAllResult).toBe(SearchCategory.ExternalContents)
      expect(mockSearchV3Service.searchExternalContent).toHaveBeenCalled()
    })

    it('applies the live typeOfEvents filter', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ typeOfEvents: ['live'], organisation: ['org1'] })
      expect(component.searchRequestEvents.request.filters.startDateTimeInEpoch).toBeDefined()
      expect(component.searchRequestEvents.request.filters.endDateTimeInEpoch).toBeDefined()
    })

    it('applies the upcoming typeOfEvents filter', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ typeOfEvents: ['upcoming'], organisation: ['org1'] })
      expect(component.searchRequestEvents.request.filters.startDateTimeInEpoch).toBeDefined()
    })

    it('applies the past events typeOfEvents filter', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ typeOfEvents: ['past events'], organisation: ['org1'] })
      expect(component.searchRequestEvents.request.filters.endDateTimeInEpoch).toBeDefined()
    })

    it('applies the resourceType filter and adds createdFor for samuhik charcha', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ resourceType: ['samuhik charcha'], organisation: ['org1'] })
      expect(component.searchRequestEvents.request.filters.createdFor).toEqual(['org-1'])
    })

    it('applies the resourceType filter without adding createdFor for other types', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ resourceType: ['other'], organisation: ['org1'] })
      expect(component.searchRequestEvents.request.filters.resourceType).toEqual(['other'])
      expect(component.searchRequestEvents.request.filters.createdFor).toBeUndefined()
    })

    it('applies Descending sort for People', async () => {
      const component = createComponent({})
      component.searchSortFilter = SortType.Descending
      await component.applySearchFilter({ organisation: ['org1'] })
      expect(component.searchRequestPeoples.sort_by.firstName).toBe(SortType.Descending)
    })

    it('applies competencyThemeKey filter across requests', async () => {
      const component = createComponent({})
      const key = component.competencyThemeKey
      await component.applySearchFilter({ [key]: ['Theme1'], organisation: ['org1'] })
      expect(component.searchRequestCourse.request.filters[key]).toEqual(['Theme1'])
      expect(component.compentencyKeyExist).toBe(true)
    })

    it('applies competencySubThemeKey filter across requests', async () => {
      const component = createComponent({})
      const key = component.competencySubThemeKey
      await component.applySearchFilter({ [key]: ['SubTheme1'], organisation: ['org1'] })
      expect(component.searchRequestCourse.request.filters[key]).toEqual(['SubTheme1'])
      expect(component.compentencyKeyExist).toBe(true)
    })

    it('returns early via shouldReturnFromHere when exactly one filter is selected', async () => {
      const component = createComponent({})
      const searchSpy = jest.spyOn(component, 'searchCourses')
      await component.applySearchFilter({ organisation: ['org1'] })
      expect(component.shouldReturnFromHere).toBe(false)
      expect(searchSpy).not.toHaveBeenCalled()
    })

    it('dispatches to searchCourses via the Courses filter key', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ [SearchCategory.Courses]: ['x'], organisation: ['org1'] })
      expect(component.seeAllResult).toBe(SearchCategory.Courses)
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
    })

    // Remaining seeAllResult branches of the searchSortFilter matrix (a handful of each sort
    // type/category combination are already exercised above by name)
    const sortMatrix: Array<[string, any, any, (c: any) => any, any]> = [
      ['MostRelevent + Events', SortType.MostRelevent, SearchCategory.Events, (c: any) => c.searchRequestEvents.request.sort_by, {}],
      ['MostRelevent + Resources', SortType.MostRelevent, SearchCategory.Resources, (c: any) => c.searchRequestResources.request.sort_by, {}],
      ['RecentlyAdded + Courses', SortType.RecentlyAdded, SearchCategory.Courses, (c: any) => c.searchRequestCourse.request.sort_by.createdOn, 'desc'],
      ['RecentlyAdded + Events', SortType.RecentlyAdded, SearchCategory.Events, (c: any) => c.searchRequestEvents.request.sort_by.startDate, 'desc'],
      ['RecentlyAdded + Communities', SortType.RecentlyAdded, SearchCategory.Communities, (c: any) => c.searchRequestCommunities.orderDirection, 'desc'],
      ['RecentlyAdded + People', SortType.RecentlyAdded, SearchCategory.People, (c: any) => c.searchRequestPeoples.sort_by.createdDate, 'desc'],
      ['RecentlyAdded + Resources', SortType.RecentlyAdded, SearchCategory.Resources, (c: any) => c.searchRequestResources.request.sort_by.createdOn, 'desc'],
      ['RecentlyAdded + ExternalContents', SortType.RecentlyAdded, SearchCategory.ExternalContents, (c: any) => c.searchRequestExternal.orderBy, 'createdOn'],
      ['HighestRated + none', SortType.HighestRated, '', (c: any) => c.searchRequestCourse.request.sort_by.avgRating, 'desc'],
      ['HighestRated + Courses', SortType.HighestRated, SearchCategory.Courses, (c: any) => c.searchRequestCourse.request.sort_by.avgRating, 'desc'],
      ['HighestRated + Resources', SortType.HighestRated, SearchCategory.Resources, (c: any) => c.searchRequestResources.request.sort_by.avgRating, 'desc'],
      ['AtoZ + none', SortType.AtoZ, '', (c: any) => c.searchRequestCourse.request.sort_by.name, SortType.Ascending],
      ['AtoZ + Courses', SortType.AtoZ, SearchCategory.Courses, (c: any) => c.searchRequestCourse.request.sort_by.name, SortType.Ascending],
      ['AtoZ + Events', SortType.AtoZ, SearchCategory.Events, (c: any) => c.searchRequestEvents.request.sort_by.name, SortType.Ascending],
      ['AtoZ + Resources', SortType.AtoZ, SearchCategory.Resources, (c: any) => c.searchRequestResources.request.sort_by.name, SortType.Ascending],
      ['AtoZ + ExternalContents', SortType.AtoZ, SearchCategory.ExternalContents, (c: any) => c.searchRequestExternal.orderDirection, SortType.Ascending],
      ['ZtoA + none', SortType.ZtoA, '', (c: any) => c.searchRequestCourse.request.sort_by.name, SortType.Descending],
      ['ZtoA + Courses', SortType.ZtoA, SearchCategory.Courses, (c: any) => c.searchRequestCourse.request.sort_by.name, SortType.Descending],
      ['ZtoA + Events', SortType.ZtoA, SearchCategory.Events, (c: any) => c.searchRequestEvents.request.sort_by.name, SortType.Descending],
      ['ZtoA + ExternalContents', SortType.ZtoA, SearchCategory.ExternalContents, (c: any) => c.searchRequestExternal.orderDirection, SortType.Descending],
    ]

    it.each(sortMatrix)('applies %s sort', async (_label: any, sortType: any, seeAllResult: any, getActual: any, expected: any) => {
      const component = createComponent({})
      component.searchSortFilter = sortType
      component.seeAllResult = seeAllResult
      await component.applySearchFilter({ organisation: ['org1'] })
      expect(getActual(component)).toEqual(expected)
    })

    // Remaining single-line selectedFilters key branches not already covered above
    const staticFilterKeyMatrix: Array<[string, string, any, (c: any) => any, any]> = [
      ['Case Study', 'Case Study', ['sec1'], (c: any) => c.searchRequestCourse.request.filters.sectorId, ['sec1']],
      ['competencyArea', 'competencyArea', ['a'], (c: any) => c.searchRequestCommunities.filterCriteriaMap.competencyArea, ['a']],
      ['orgName', 'orgName', ['org'], (c: any) => c.searchRequestCommunities.filterCriteriaMap.orgName, ['org']],
      ['topicName', 'topicName', ['t'], (c: any) => c.searchRequestCommunities.filterCriteriaMap.topicName, ['t']],
      ['designation', 'profileDetails.professionalDetails.designation', ['d'], (c: any) => c.searchRequestPeoples.filters['profileDetails.professionalDetails.designation'], ['d']],
      ['rootOrgName', 'rootOrgName', ['r'], (c: any) => c.searchRequestPeoples.filters.rootOrgName, ['r']],
      ['sourceName', 'sourceName', ['s'], (c: any) => c.searchRequestEvents.request.filters.sourceName, ['s']],
      ['sectorId', 'sectorId', ['sec'], (c: any) => c.searchRequestCourse.request.filters.sectorId, ['sec']],
      ['subSectorId', 'subSectorId', ['sub'], (c: any) => c.searchRequestCourse.request.filters.subSectorId, ['sub']],
      ['sectorNameResource', FacetType.sectorNameResource, ['snr'], (c: any) => c.searchRequestResources.request.filters[FacetType.sectorNameResource], ['snr']],
      ['subSectorNameResource', FacetType.subSectorNameResource, ['ssnr'], (c: any) => c.searchRequestResources.request.filters[FacetType.subSectorNameResource], ['ssnr']],
      ['resourceCategory', FacetType.resourceCategory, ['rc'], (c: any) => c.searchRequestResources.request.filters[FacetType.resourceCategory], ['rc']],
      ['contentPartners', FacetType.contentPartners, ['cp'], (c: any) => c.searchRequestExternal.filterCriteriaMap[FacetType.contentPartners], ['cp']],
      ['topic', FacetType.topic, ['tp'], (c: any) => c.searchRequestExternal.filterCriteriaMap[FacetType.topic], ['tp']],
    ]

    it.each(staticFilterKeyMatrix)('applies the %s filter key', async (_label: any, key: any, value: any, getActual: any, expected: any) => {
      const component = createComponent({})
      await component.applySearchFilter({ [key]: value, organisation: ['org1'] })
      expect(getActual(component)).toEqual(expected)
    })

    it('applies sector/subSector filters for courses and resources', async () => {
      const component = createComponent({})
      await component.applySearchFilter({
        [FacetType.sectorNames_v1]: ['sec1'],
        [FacetType.subSectorNames_v1]: ['sub1'],
        organisation: ['org1'],
      })
      expect(component.searchRequestCourse.request.filters[FacetType.sectorNames_v1]).toEqual(['sec1'])
      expect(component.searchRequestResources.request.filters[FacetType.subSectorNames_v1]).toEqual(['sub1'])
    })

    it('applies resourceCategory and content-partner filters', async () => {
      const component = createComponent({})
      await component.applySearchFilter({
        [FacetType.resourceCategory]: ['cat1'],
        [FacetType.contentPartners]: ['partner1'],
        organisation: ['org1'],
      })
      expect(component.searchRequestResources.request.filters[FacetType.resourceCategory]).toEqual(['cat1'])
      expect(component.searchRequestExternal.filterCriteriaMap[FacetType.contentPartners]).toEqual(['partner1'])
    })

    it('pushes unmatched keys into courseCategory as a fallback', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ someUnknownFacet: ['val1'], organisation: ['org1'] })
      expect(component.searchRequestCourse.request.filters.courseCategory).toEqual(
        expect.arrayContaining(['val1']),
      )
    })

    it('returns early without dispatching a search when only one filter is applied and not in explore mode', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ someUnknownFacet: ['val1'] })
      expect(mockSearchV3Service.searchCoursesv5).not.toHaveBeenCalled()
    })

    it('triggers searchCourses immediately when in explore mode with a single filter', async () => {
      const component = createComponent({ tab: 'explore' })
      await component.applySearchFilter({ someUnknownFacet: ['val1'] })
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalledTimes(1)
    })

    it('dispatches the default course/event/people/community search when nothing else matched', async () => {
      const component = createComponent({})
      await component.applySearchFilter({ organisation: ['org1'], language: ['en'] })
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCoursesv4).toHaveBeenCalled()
      expect(mockSearchV3Service.searchConnections).toHaveBeenCalled()
      expect(mockSearchV3Service.searchCommunity).toHaveBeenCalled()
    })

    it('dispatches searchCourses for the CaseStudy category', async () => {
      const component = createComponent({})
      component.seeAllResult = SearchCategory.CaseStudy
      await component.applySearchFilter({ organisation: ['org1'], language: ['en'] })
      expect(mockSearchV3Service.searchCoursesv5).toHaveBeenCalled()
    })
  })
})

// KB-16126: on tablet and m-web the results header had extra side/top spacing and oversized text.
describe('LearnSearchComponent styles (KB-16126)', () => {
  const html = readFileSync(join(__dirname, 'learn-search.component.html'), 'utf8')
  const scss = readFileSync(join(__dirname, 'learn-search.component.scss'), 'utf8')

// returns the body of the first `<prefix> {` block, matching nested braces
  const blockAfter = (src: string, prefix: string): string => {
    const start = src.indexOf(`${prefix} {`)
    if (start === -1) { return '' }
    let depth = 0
    for (let i = src.indexOf('{', start); i < src.length; i += 1) {
      if (src[i] === '{') { depth += 1 }
      if (src[i] === '}') { depth -= 1 }
      if (depth === 0) { return src.slice(start, i + 1) }
    }
    return ''
  }

  const narrow = blockAfter(scss, '@media (max-width: 959px)')

  it('uses the classes the small-screen styles target', () => {
    expect(html).toMatch(/^<div class="learnsearch margin-top-l margin-bottom-l">/)
    expect(html).toContain('class="showingResult mt-4 mb-6"')
    expect(html).toContain('class="result-meta flex items-center justify-between flex-wrap"')
  })

  it('removes the side and top margins of the page below 960px', () => {
    const page = blockAfter(narrow, '.learnsearch')
    expect(page).toMatch(/margin-left: 0;/)
    expect(page).toMatch(/margin-right: 0;/)
    expect(blockAfter(page, '&.margin-top-l')).toMatch(/margin-top: 0 !important;/)
  })

  it('tightens the "showing results for" line below 960px', () => {
    const showing = blockAfter(narrow, '.content-wrapper .showingResult')
    expect(showing).toMatch(/font-size: 15px;/)
    expect(showing).toMatch(/margin-top: 0 !important;/)
    expect(showing).toMatch(/margin-bottom: 12px !important;/)
  })

  it('tightens the results summary below 960px', () => {
    const meta = blockAfter(narrow, '.content-wrapper .result-meta')
    expect(meta).toMatch(/height: auto;/)
    expect(meta).toMatch(/margin-bottom: 8px !important;/)
    expect(blockAfter(meta, 'span')).toMatch(/font-size: 18px;/)
  })
})
