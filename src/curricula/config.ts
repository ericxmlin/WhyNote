export type Label = string
export type Subject = {
  slug: string
  label: Label
  topics: Label[]
  versions?: string[]
  types?: string[]
  focus?: Label
  reference?: string
}
export type Curriculum = {
  label: Label
  grades: Label[]
  defaultGrade: string
  versions: string[]
  subjects: Subject[]
  types: string[]
  focus: Label
  source: Label
}

export const chinaSource = 'WhyBook general concepts v1 · Textbook sequence unverified'
export const otherEditions = ['Not sure yet', 'Other edition']
export const calculation = ['Multiple choice', 'Fill in the blank', 'Open response', 'Calculation']
export const experiment = [...calculation, 'Experiment']
export const reading = ['Multiple choice', 'Fill in the blank', 'Reading comprehension', 'Writing']
export const humanities = ['Multiple choice', 'Fill in the blank', 'Short answer', 'Source analysis']
export const generalTypes = [...humanities, 'Open response', 'Other']
