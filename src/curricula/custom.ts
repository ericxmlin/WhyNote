import { generalTypes, type Curriculum } from './config'

export const custom: Curriculum = {
  label: 'Custom Curriculum',
  grades: [...Array.from({ length: 12 }, (_, i) => 'Grade ' + (i + 1)), 'Other'],
  defaultGrade: 'Other',
  versions: ['Custom', 'Not sure yet'],
  subjects: [],
  types: generalTypes,
  focus: 'Follow the learner’s course context and clarify any missing information.',
  source: 'User defined',
}
