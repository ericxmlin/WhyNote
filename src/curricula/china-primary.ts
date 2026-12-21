import { calculation, chinaSource, humanities, otherEditions, reading, type Curriculum } from './config'

export const chinaPrimary: Curriculum = {
  label: 'Mainland China Primary School',
  grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'],
  defaultGrade: 'Grade 5',
  versions: otherEditions,
  types: ['Multiple choice', 'Fill in the blank', 'True or false', 'Short answer'],
  focus: 'Start with a concrete example and check one small step at a time.',
  source: chinaSource,
  subjects: [
    {
      slug: 'chinese',
      label: 'Chinese Language',
      types: reading,
      versions: ['National edition'],
      topics: [
        'Characters and sounds',
        'Vocabulary in context',
        'Sentences',
        'Reading comprehension',
        'Composition',
      ],
    },
    {
      slug: 'math',
      label: 'Mathematics',
      types: [...calculation, 'Word problem', 'True or false'],
      versions: ['PEP', 'Beijing Normal University', 'Jiangsu Education'],
      topics: [
        'Whole-number operations',
        'Decimal multiplication',
        'Decimal division',
        'Fractions',
        'Unit conversion',
        'Shapes and area',
        'Perimeter',
        'Data and charts',
      ],
    },
    {
      slug: 'english',
      label: 'English',
      types: reading,
      versions: ['PEP', 'FLTRP', 'Yilin'],
      topics: ['Letters and sounds', 'Vocabulary', 'Sentence patterns', 'Dialogues'],
    },
    {
      slug: 'science',
      label: 'Science',
      versions: ['Educational Science', 'Jiangsu Education'],
      topics: ['Observation and measurement', 'Matter and change', 'Living things', 'Earth and space'],
    },
    {
      slug: 'ethics',
      label: 'Ethics and Law',
      types: humanities,
      versions: ['National edition'],
      topics: ['Self-awareness', 'Family and school', 'Rules and responsibility', 'Safety and health'],
    },
  ],
}
