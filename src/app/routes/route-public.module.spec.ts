import { createNgModule, Injector } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { HttpClient } from '@angular/common/http'
import { autoMock } from 'src/testing/auto-mock'
import { RoutePublicModule } from './route-public.module'
import { AppPublicGroupResolverService } from './public/public-signup/group-resolver.service'
import { SignupService } from './public/public-signup/signup.service'

/**
 * /public is lazy loaded, so the router creates RoutePublicModule in its own child injector of
 * the root injector. Every resolver on its routes has to be resolvable there: a missing provider
 * makes the navigation fail with NG0201, and on a first load Angular then restores the URL to '/'
 * and renders nothing (first-time Parichay login landing on /public/welcome showed a blank '/').
 */
describe('RoutePublicModule', () => {
  // the root injector as the app has it: no PublicSignupModule (that is lazy, under /public/signup)
  beforeEach(() => TestBed.configureTestingModule({
    providers: [
      { provide: HttpClient, useValue: autoMock() },
      { provide: SignupService, useValue: autoMock() },
    ],
  }))

  it('provides AppPublicGroupResolverService for the /public/welcome "group" resolver', () => {
    const moduleRef = createNgModule(RoutePublicModule, TestBed.inject(Injector))
    expect(moduleRef.injector.get(AppPublicGroupResolverService)).toBeInstanceOf(AppPublicGroupResolverService)
  })
})
