import type { Curriculum, Label, Subject } from './config'

// General concept tags. AP Central's public course outlines for the
// focused courses inform the scope. No official numbering, point values,
// CED year or endorsement is implied. A verified annual CED can be added as
// a new version without changing the version stored on existing questions.
export const apVersion = 'WhyBook AP v1 · Unverified'
const calculus: Label[] = [
  'Limits and Continuity',
  'Definition of a Derivative',
  'Chain Rule',
  'Implicit Differentiation',
  'Related Rates',
  'Extrema',
  'Mean Value Theorem',
  'Definite Integrals',
  'Fundamental Theorem of Calculus',
  'Differential Equations',
  'Volumes of Revolution',
]
const mechanics: Label[] = [
  'Kinematics',
  'Free-Body Diagrams',
  'Newton’s Second Law',
  'Work and Energy',
  'Conservation of Momentum',
  'Impulse',
  'Torque',
  'Rotational Inertia',
  'Angular Momentum',
  'Simple Harmonic Motion',
]
const history = ['MCQ', 'SAQ', 'DBQ', 'LEQ']
const standard = ['MCQ', 'FRQ']

function subject(slug: string, name: string, topics: Label[], extra: Partial<Subject> = {}): Subject {
  const paths: Record<string, string> = {
    'physics-c-em': 'physics-c-electricity-and-magnetism',
    'us-history': 'united-states-history',
    'world-history': 'world-history-modern',
    'english-language': 'english-language-and-composition',
    'english-literature': 'english-literature-and-composition',
  }
  const reference = 'https://apcentral.collegeboard.org/courses/ap-' + (paths[slug] ?? slug)
  return { slug, label: name, topics, reference, ...extra }
}

function priority(slug: string, name: string, topics: Label[], focus: Label): Subject {
  return subject(slug, name, topics, { focus })
}

export const ap: Curriculum = {
  label: 'Advanced Placement (AP)',
  grades: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Other'],
  defaultGrade: 'Grade 11',
  versions: [apVersion],
  types: standard,
  focus: 'Preserve the question and its terminology and justify claims with evidence.',
  source: 'WhyBook general concepts v1 · Official alignment unverified',
  subjects: [
    priority(
      'chemistry',
      'AP Chemistry',
      [
        'Chemical Equilibrium',
        'Equilibrium Constant',
        'Reaction Quotient',
        'Le Châtelier’s Principle',
        'Electron Configuration',
        'Chemical Bonding',
        'Intermolecular Forces',
        'Stoichiometry',
        'Redox Reactions',
        'Reaction Rates',
        'Activation Energy',
        'Enthalpy',
        'Titration',
        'Buffers',
        'Free Energy',
        'Electrochemistry',
      ],
      'Connect particle models and balanced equations to observations. Check stoichiometry, charges and significant figures. Distinguish reaction rate from equilibrium position.',
    ),
    priority(
      'calculus-bc',
      'AP Calculus BC',
      [
        ...calculus,
        'Integration by Parts',
        'Parametric Equations',
        'Polar Coordinates',
        'Vector-Valued Functions',
        'Infinite Series',
        'Taylor Polynomials',
        'Interval of Convergence',
      ],
      'Explain why each theorem applies. Check notation and bounds for derivatives and integrals. Test endpoints separately when finding intervals of convergence.',
    ),
    priority(
      'physics-1',
      'AP Physics 1: Algebra-Based',
      [...mechanics, 'Hydrostatics', 'Continuity Equation'],
      'Draw a free-body diagram, choose positive directions and check units. Use algebra and graphs accessible in AP Physics 1.',
    ),
    priority(
      'biology',
      'AP Biology',
      [
        'Cell Structure',
        'Membrane Transport',
        'Osmosis',
        'Enzyme Activity',
        'Photosynthesis',
        'Cellular Respiration',
        'Cell Signaling',
        'Meiosis',
        'Inheritance',
        'Gene Expression',
        'Natural Selection',
        'Ecosystems',
        'Experimental Design',
      ],
      'Connect observations and controls to a biological mechanism. Separate the trend in the data from the strength of a causal claim.',
    ),
    priority(
      'calculus-ab',
      'AP Calculus AB',
      calculus,
      'Justify calculus arguments with intervals, assumptions, limits, derivatives and integrals.',
    ),
    priority(
      'physics-c-mechanics',
      'AP Physics C: Mechanics',
      [...mechanics, 'Work by a Variable Force', 'Differential Equation Models'],
      'Check initial conditions, integration bounds and units in calculus-based models.',
    ),
    priority(
      'statistics',
      'AP Statistics',
      [
        'Distributions',
        'Sampling Methods',
        'Experimental Design',
        'Conditional Probability',
        'Random Variables',
        'Binomial Distribution',
        'Sampling Distributions',
        'Confidence Intervals',
        'Hypothesis Testing',
        'Population Proportions',
        'Population Means',
        'Linear Regression',
      ],
      'Specify variables, check sampling conditions, choose a method and interpret findings in context.',
    ),
    subject('precalculus', 'AP Precalculus', [
      'Polynomial Functions',
      'Rational Functions',
      'Exponential and Logarithmic Functions',
      'Trigonometric Functions',
    ]),
    subject('physics-2', 'AP Physics 2: Algebra-Based', [
      'Thermodynamics',
      'Electric Fields',
      'Circuits',
      'Magnetic Fields',
      'Geometric Optics',
      'Modern Physics',
    ]),
    subject('physics-c-em', 'AP Physics C: Electricity and Magnetism', [
      'Gauss’s Law',
      'Electric Potential',
      'Capacitance',
      'Circuits',
      'Magnetic Fields',
      'Electromagnetic Induction',
    ]),
    subject('environmental-science', 'AP Environmental Science', [
      'Biodiversity',
      'Population Dynamics',
      'Energy Resources',
      'Pollution',
      'Global Change',
    ]),
    subject(
      'psychology',
      'AP Psychology',
      ['Research Methods', 'Cognition', 'Learning', 'Social Psychology', 'Mental Health'],
      { types: [...standard, 'AAQ', 'EBQ'] },
    ),
    subject('microeconomics', 'AP Microeconomics', [
      'Supply and Demand',
      'Elasticity',
      'Market Structures',
      'Externalities',
    ]),
    subject('macroeconomics', 'AP Macroeconomics', [
      'GDP',
      'Inflation',
      'Fiscal Policy',
      'Monetary Policy',
      'Exchange Rates',
    ]),
    subject(
      'us-history',
      'AP United States History',
      [
        'Independence and Founding',
        'Civil War and Reconstruction',
        'Industrialization',
        'Civil Rights Movement',
      ],
      { types: history },
    ),
    subject(
      'world-history',
      'AP World History: Modern',
      ['Trade Networks', 'Empire Building', 'Industrial Revolution', 'Global Conflict', 'Globalization'],
      { types: history },
    ),
    subject('computer-science-a', 'AP Computer Science A', [
      'Objects and Methods',
      'Selection and Iteration',
      'Class Design',
      'Data Collections',
    ]),
    subject(
      'computer-science-principles',
      'AP Computer Science Principles',
      ['Data Representation', 'Algorithms', 'Networks', 'Impacts of Computing'],
      { types: ['MCQ', 'Written Response', 'Create'] },
    ),
    subject('english-language', 'AP English Language and Composition', [
      'Synthesis',
      'Rhetorical Analysis',
      'Argumentation',
      'Style',
    ]),
    subject('english-literature', 'AP English Literature and Composition', [
      'Characterization',
      'Narrative Perspective',
      'Imagery',
      'Poetry Analysis',
    ]),
  ],
}
