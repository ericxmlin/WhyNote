import { calculation, experiment, humanities, reading, type Curriculum, type Subject } from './config'

// Broad age bands for schools that do not follow a named curriculum. No
// region or textbook sequence is inferred from the learner's location.
function school(
  label: string,
  gradeNumbers: number[],
  defaultGrade: number,
  focus: string,
  subjects: Subject[],
): Curriculum {
  return {
    label,
    grades: gradeNumbers.map((n) => 'Grade ' + n),
    defaultGrade: 'Grade ' + defaultGrade,
    versions: ['WhyBook general v1', 'Other edition'],
    types: humanities,
    source: 'WhyBook general topics · School alignment unverified',
    focus,
    subjects: subjects.map((subject) => ({ ...subject, label: label + ' ' + subject.label })),
  }
}

function subject(slug: string, label: string, topics: string[], types = humanities): Subject {
  return { slug, label, topics, types }
}
const math = (topics: string[], types: string[]) => subject('math', 'Mathematics', topics, types)
const social = subject('social-studies', 'Social Studies', [
  'Communities',
  'Government',
  'Resources',
  'Citizenship',
])
const english = subject(
  'english',
  'English',
  ['Reading comprehension', 'Grammar', 'Textual evidence', 'Writing'],
  reading,
)
const history = subject('history', 'History', [
  'Chronology',
  'Historical sources',
  'Cause and effect',
  'Continuity and change',
])
const geography = subject('geography', 'Geography', ['Maps', 'Climate', 'Population', 'Natural resources'])
const science = subject(
  'science',
  'Science',
  ['Measurement', 'Matter', 'Forces', 'Life cycles', 'Earth and space'],
  experiment,
)

export const primary = school(
  'Primary School',
  [1, 2, 3, 4, 5, 6],
  5,
  'Use everyday objects and pictures. Explain one small arithmetic step at a time and check it with a concrete example.',
  [
    math(
      [
        'Place Value',
        'Addition and Subtraction',
        'Multiplication',
        'Division',
        'Fractions',
        'Decimals',
        'Measurement',
        'Length and Area',
        'Data Displays',
      ],
      [...calculation, 'Word problem'],
    ),
    english,
    science,
    social,
  ],
)
export const middle = school(
  'Middle School',
  [6, 7, 8, 9],
  8,
  'Explain the rule behind each step. Use diagrams, ratios and introductory algebra, then check the result against the original conditions.',
  [
    math(
      [
        'Rational Numbers',
        'Proportions',
        'Percentages',
        'Linear Equations',
        'Linear Functions',
        'Exponents',
        'Geometry',
        'Probability',
        'Statistics',
      ],
      [...calculation, 'Word problem'],
    ),
    english,
    science,
    subject('physics', 'Physics', ['Motion', 'Forces', 'Pressure', 'Waves', 'Circuits'], experiment),
    subject(
      'chemistry',
      'Chemistry',
      ['Atoms', 'Chemical Formulas', 'Chemical Reactions', 'Acids and Bases'],
      experiment,
    ),
    subject('biology', 'Biology', ['Cells', 'Heredity', 'Body Systems', 'Ecosystems'], experiment),
    history,
    geography,
    social,
  ],
)
export const high = school(
  'High School',
  [9, 10, 11, 12],
  11,
  'State assumptions and show the key derivation or evidence. Check boundary cases, notation and units using high school methods.',
  [
    math(
      [
        'Quadratic Functions',
        'Domain Restrictions',
        'Polynomials',
        'Exponential Functions',
        'Trigonometry',
        'Sequences',
        'Analytic Geometry',
        'Probability',
        'Statistics',
      ],
      [...calculation, 'Proof'],
    ),
    english,
    subject(
      'physics',
      'Physics',
      [
        'Kinematics',
        'Forces',
        'Conservation of Energy',
        'Momentum',
        'Circular Motion',
        'Waves',
        'Electric Fields',
        'Circuits',
      ],
      experiment,
    ),
    subject(
      'chemistry',
      'Chemistry',
      [
        'Amounts of Substance',
        'Stoichiometry',
        'Molar Concentration',
        'Chemical Bonding',
        'Redox Reactions',
        'Equilibrium',
        'Reaction Rates',
      ],
      experiment,
    ),
    subject(
      'biology',
      'Biology',
      ['Cells', 'Genetics', 'Ecology', 'Evolution', 'Cellular Respiration', 'Experimental Design'],
      experiment,
    ),
    history,
    geography,
    social,
  ],
)
