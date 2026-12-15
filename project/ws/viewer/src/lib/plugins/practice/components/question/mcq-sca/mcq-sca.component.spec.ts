import { BehaviorSubject } from 'rxjs'
import { SingleChoiseQuesComponent } from './mcq-sca.component'

jest.mock('../../../practice.service', () => ({ PracticeService: jest.fn() }))

describe('SingleChoiseQuesComponent', () => {
  let practiceSvc: { displayCorrectAnswer: BehaviorSubject<boolean>, shCorrectAnswer: jest.Mock }

  const create = () => new SingleChoiseQuesComponent(practiceSvc as any)
  const option = (optionId: string) => ({ optionId, text: `Option ${optionId}`, isCorrect: false })

  beforeEach(() => {
    practiceSvc = {
      displayCorrectAnswer: new BehaviorSubject<boolean>(false),
      shCorrectAnswer: jest.fn(),
    }
  })

  describe('optionsInGrid (questionnaire layout)', () => {
    it.each(['Baseline Assessment', 'Endline Assessment'])('lays the options out in a grid for "%s"', category => {
      const component = create()
      component.contextCategory = category
      expect(component.optionsInGrid).toBe(true)
    })

    it.each(['', 'Final Milestone Assessment'])('keeps the single column for "%s"', category => {
      const component = create()
      component.contextCategory = category
      expect(component.optionsInGrid).toBe(false)
    })
  })

  describe('ngOnInit', () => {
    it('copies the question text and follows the show-answer flag', () => {
      const component = create()
      component.question = { ...component.question, question: 'Statutes relating to IP can be enacted:' }

      component.ngOnInit()
      expect(component.localQuestion).toBe('Statutes relating to IP can be enacted:')
      expect(component.showAns).toBe(false)

      practiceSvc.displayCorrectAnswer.next(true)
      expect(component.showAns).toBe(true)
    })

    it('drops the previous subscription when initialised again', () => {
      const component = create()
      component.ngOnInit()
      const first = component.shCorrectAnsSubscription!
      const unsubscribe = jest.spyOn(first, 'unsubscribe')

      component.ngOnInit()

      expect(unsubscribe).toHaveBeenCalled()
      expect(component.shCorrectAnsSubscription).not.toBe(first)
    })
  })

  describe('isSelected', () => {
    it('is true only for options in the selected list', () => {
      const component = create()
      component.itemSelectedList = ['2']
      expect(component.isSelected(option('2'))).toBe(true)
      expect(component.isSelected(option('1'))).toBe(false)
    })

    it('is falsy when nothing has been selected yet', () => {
      const component = create()
      component.itemSelectedList = undefined as any
      expect(component.isSelected(option('1'))).toBeFalsy()
    })
  })

  describe('updateParent (fired when an option box is clicked)', () => {
    it('emits the option id for regular assessments', () => {
      const component = create()
      const emit = jest.spyOn(component.update, 'emit')
      component.updateParent('3', true)
      expect(emit).toHaveBeenCalledWith('3')
    })

    it('emits index and status for optional-weightage assessments', () => {
      const component = create()
      component.assessmentType = 'optionalWeightage'
      const emit = jest.spyOn(component.update, 'emit')
      component.updateParent('3', true)
      expect(emit).toHaveBeenCalledWith({ index: '3', status: true })
    })
  })

  describe('getSanitizeString', () => {
    it('decodes escaped angle brackets and non-breaking spaces', () => {
      expect(create().getSanitizeString('&lt;b&gt;Only&nbsp;Parliament&lt;/b&gt;')).toBe('<b>Only Parliament</b>')
    })

    it.each([undefined, null, 42])('returns non-string input (%p) unchanged', value => {
      expect(create().getSanitizeString(value)).toBe(value)
    })
  })

  describe('ngOnDestroy', () => {
    it('resets show-answer mode and unsubscribes', () => {
      const component = create()
      component.ngOnInit()
      const unsubscribe = jest.spyOn(component.shCorrectAnsSubscription!, 'unsubscribe')

      component.ngOnDestroy()

      expect(practiceSvc.shCorrectAnswer).toHaveBeenCalledWith(false)
      expect(unsubscribe).toHaveBeenCalled()
    })

    it('resets show-answer mode even when never initialised', () => {
      const component = create()
      component.ngOnDestroy()
      expect(practiceSvc.shCorrectAnswer).toHaveBeenCalledWith(false)
    })
  })
})
