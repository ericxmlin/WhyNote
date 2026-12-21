import type { Example } from './samples'

export const quadratic: Example = {
  courseId: 'high-math',
  title: 'Minimum of a Quadratic Function',
  unit: 'Functions',
  topic: 'Quadratic Functions',
  type: 'Open response',
  objective: 'Find an extreme value on a closed interval by comparing allowed inputs.',
  difficulty: 3,
  body: 'Find the minimum value of $f(x)=x^2-4x+3$ on the interval $[0,1]$.',
  myAnswer: '$-1$',
  work: [
    ['correct', '$f(x)=(x-2)^2-1$', 'Expanding the square gives the original expression.'],
    ['correct', 'The vertex is at $x=2$.', 'The squared term is zero at $x=2$.'],
    ['incorrect', 'The minimum is $-1$.', 'The vertex lies outside the allowed interval.'],
  ],
  mistakeCategory: 'Missing Condition',
  mistakeTitle: 'Missing Domain Restriction',
  evidence:
    'The vertex at $x=2$ lies outside $[0,1]$. The function decreases on this interval, so the minimum occurs at $x=1$.',
  whyItHappened:
    'You found the minimum over all real numbers. Getting $-1$ requires the squared term to equal zero, and no input in $[0,1]$ makes that happen.',
  howToFix:
    'The function decreases throughout $[0,1]$. The allowed input closest to the vertex is the right endpoint. Evaluate $f(1)=1-4+3=0$.',
  takeaway:
    'Before using a vertex as an extreme point, check whether its x-coordinate lies inside the given interval.',
  concepts: ['Quadratic Functions', 'Domain Restrictions', 'Minimum and Maximum Values'],
  vocabulary: ['Vertex', 'Closed interval', 'Endpoint', 'Minimum'],
  solution: {
    analysis: 'Only the part of the parabola between $x=0$ and $x=1$ counts.',
    approach: 'Complete the square to see how the value changes with distance from the vertex.',
    steps: [
      'Write $f(x)=(x-2)^2-1$. The vertex is $(2,-1)$.',
      'As $x$ increases from $0$ to $1$, its distance from $2$ falls from $2$ to $1$. Its squared distance decreases too.',
      'Compare the endpoints. We have $f(0)=3$ and $f(1)=0$. The smaller value occurs at $x=1$.',
    ],
    final: '$0$',
    mistakes:
      'Using the unrestricted minimum skips the interval check. Giving only $x=1$ identifies the input when the question asks for the value.',
    examAnswer:
      'For $0\\le x\\le1$, we have $2-x\\ge1$. Thus $f(x)=(2-x)^2-1\\ge0$, with equality at $x=1$. The minimum value is $0$.',
    hints: ['What input would make $(x-2)^2$ equal zero?', 'Which allowed input is closest to $2$?'],
  },
}

export const schoolSamples: Example[] = [
  {
    courseId: 'primary-math',
    title: 'Sharing a Tray of Brownies',
    unit: 'Adding fractions',
    topic: 'Fractions',
    type: 'Word problem',
    difficulty: 2,
    objective: 'Add fractions of the same whole using equal-sized pieces.',
    body: 'A tray of brownies is cut into 8 equal pieces. Jo takes $\\tfrac14$ of the tray and Mina takes $\\tfrac38$ of the tray. What fraction of the tray do they take altogether?',
    myAnswer: '$\\tfrac5{16}$',
    work: [
      [
        'correct',
        'One fourth is two pieces, so Jo takes $\\tfrac28$.',
        'Two of the eight pieces make a quarter of the tray.',
      ],
      [
        'correct',
        'Mina takes three pieces. That makes five pieces in all.',
        'The two groups contain $2+3=5$ pieces.',
      ],
      ['incorrect', '$\\tfrac28+\\tfrac38=\\tfrac5{16}$', 'The tray still has eight equal pieces in total.'],
    ],
    mistakeCategory: 'Conceptual Error',
    mistakeTitle: 'Counting the Tray Twice',
    evidence: 'Your count of five pieces is right. The 16 on the bottom counts all eight pieces twice.',
    whyItHappened:
      'The bottom number tells you how many equal pieces make one whole tray. Both children take pieces from the same tray, so the size of a piece stays the same.',
    howToFix:
      'Picture eight boxes. Color two for Jo and three more for Mina. Five of the eight boxes are colored, giving $\\tfrac58$.',
    takeaway: 'When the pieces are the same size, add their counts and keep the bottom number.',
    concepts: ['Equivalent Fractions', 'Equal Parts', 'Adding Fractions'],
    vocabulary: ['Whole', 'Numerator', 'Denominator'],
    solution: {
      analysis: 'Both children take pieces from one tray of eight.',
      approach: 'Count the pieces each child takes, then compare the total with eight.',
      steps: [
        'Split the eight pieces into four equal groups. Each group has $8\\div 4=2$ pieces.',
        'Jo takes two pieces. Mina takes three. Together they take $2+3=5$.',
        'Five of the eight pieces are gone and three are left. Check that $5+3=8$.',
      ],
      final: '$\\tfrac58$ of the tray',
      mistakes: 'Adding the bottom numbers would change the size of each piece.',
      examAnswer: 'Jo takes $\\tfrac28$. Together they take $\\tfrac28+\\tfrac38=\\tfrac58$ of the tray.',
      hints: [
        'How many of the eight pieces make one quarter?',
        'How many equal pieces did the tray have before anyone took a brownie?',
      ],
    },
  },
  {
    courseId: 'middle-math',
    title: 'A Minus Sign Before Parentheses',
    unit: 'Algebra',
    topic: 'Linear Equations',
    type: 'Calculation',
    difficulty: 2,
    objective: 'Distribute a negative factor and verify a linear equation by substitution.',
    body: 'Solve $7-2(x-3)=5$. Check your answer in the original equation.',
    myAnswer: '$x=-2$',
    work: [
      ['correct', '$-2\\cdot x=-2x$', 'The first term receives the negative factor.'],
      ['incorrect', '$7-2x-6=5$', 'Multiplying $-2$ by $-3$ gives $+6$.'],
      [
        'incorrect',
        '$1-2x=5$, so $x=-2$.',
        'This follows the altered equation. The sign error has changed its solution.',
      ],
    ],
    mistakeCategory: 'Sign Error',
    mistakeTitle: 'A Negative Factor Applied Only Once',
    evidence: 'The second product in your expansion is $-6$. Both factors in $(-2)(-3)$ are negative.',
    whyItHappened:
      'The minus before 2 belongs to the factor multiplying the entire expression. Missing it on the second product changes the constant term from 13 to 1.',
    howToFix:
      'Write both products. Then $7-2x+6=5$ gives $-2x=-8$ and $x=4$. Check by substitution before stopping.',
    takeaway: 'Draw an arrow from the signed factor to every term inside the parentheses.',
    concepts: ['Distributive Property', 'Signed Numbers', 'Substitution'],
    vocabulary: ['Factor', 'Constant', 'Equivalent equations'],
    solution: {
      analysis: 'You can avoid distributing altogether by treating the parentheses as a single quantity.',
      approach: 'Undo each operation in reverse order.',
      steps: [
        'Subtract 7 from both sides to get $-2(x-3)=-2$.',
        'Divide both sides by $-2$. Then $x-3=1$, so $x=4$.',
        'Substitute into the original equation. The left side is $7-2(4-3)=7-2=5$.',
      ],
      final: '$x=4$',
      mistakes: 'Distributing only the 2 and leaving the sign behind changes the equation.',
      examAnswer: '$-2(x-3)=-2$ gives $x-3=1$, so $x=4$. Substitution gives $5=5$.',
      hints: ['What happens if you subtract 7 first?', 'Which number multiplied by $-2$ gives $-2$?'],
    },
  },
  {
    courseId: 'high-physics',
    title: 'Speed at the Bottom of a Ramp',
    unit: 'Energy',
    topic: 'Conservation of Energy',
    type: 'Calculation',
    difficulty: 3,
    objective:
      'Distinguish vertical height from distance along a ramp in a change of gravitational potential energy.',
    body: 'A toy cart starts from rest at the top of a smooth ramp of length $5.0\\,\\mathrm{m}$. The top is $1.8\\,\\mathrm{m}$ above the bottom. Model the cart as a particle. Neglect friction and air resistance. Find its speed at the bottom using $g=9.8\\,\\mathrm{m/s^2}$.',
    myAnswer: '$9.9\\,\\mathrm{m/s}$',
    work: [
      [
        'correct',
        'The cart starts from rest, so $mgh=\\tfrac12 mv^2$.',
        'With negligible losses, the decrease in potential energy equals the gain in kinetic energy.',
      ],
      [
        'correct',
        'Cancel the mass. Then $v=\\sqrt{2gh}$.',
        'Taking the positive square root gives the speed.',
      ],
      [
        'incorrect',
        '$v=\\sqrt{2(9.8)(5.0)}=9.9\\,\\mathrm{m/s}$',
        'The 5.0 m length follows the slope. The vertical drop is 1.8 m.',
      ],
    ],
    mistakeCategory: 'Formula Misuse',
    mistakeTitle: 'Using the Ramp Length for Height',
    evidence: 'The calculation assigns the full ramp length to $h$.',
    whyItHappened:
      'Gravity pulls vertically. Only the vertical component of displacement contributes to its work. Using the longer sloping path overestimates the energy released and the speed.',
    howToFix: 'Use $h=1.8\\,\\mathrm{m}$. Then $v=\\sqrt{2(9.8)(1.8)}\\approx5.9\\,\\mathrm{m/s}$.',
    takeaway: 'Draw a vertical line between the two height levels before substituting into $mgh$.',
    concepts: ['Gravitational Potential Energy', 'Kinetic Energy', 'Vertical Displacement'],
    vocabulary: ['Vertical drop', 'Mechanical energy', 'Speed'],
    solution: {
      analysis:
        'The cart starts at rest. The ramp exerts a normal force perpendicular to the motion, so it does no work.',
      approach: 'Choose the bottom as zero potential energy and conserve mechanical energy.',
      steps: [
        'At the top the energy is $mg(1.8\\,\\mathrm{m})$. At the bottom it is $\\tfrac12 mv^2$.',
        'Equating these and canceling $m$ gives $v^2=2gh=35.28\\,\\mathrm{m^2/s^2}$.',
        'Take the square root and round to two significant figures.',
      ],
      final: '$5.9\\,\\mathrm{m/s}$',
      mistakes: 'The path length matters for work by friction, which is negligible here.',
      examAnswer:
        'Since mechanical energy is conserved, $v=\\sqrt{2gh}=\\sqrt{2(9.8)(1.8)}\\approx5.9\\,\\mathrm{m/s}$.',
      hints: [
        'Which measurement is parallel to the force of gravity?',
        'Set the loss of gravitational potential energy equal to the gain in kinetic energy.',
      ],
    },
  },
  {
    courseId: 'high-chemistry',
    title: 'Molarity After Dilution',
    unit: 'Solutions',
    topic: 'Molar Concentration',
    type: 'Calculation',
    difficulty: 2,
    objective: 'Use the final volume of a solution to find its molar concentration.',
    body: 'A student dilutes $25.0\\,\\mathrm{mL}$ of $0.600\\,\\mathrm{M}$ sodium chloride solution with water to a total volume of $100.0\\,\\mathrm{mL}$. What is the final molar concentration of sodium chloride?',
    myAnswer: '$0.120\\,\\mathrm{M}$',
    work: [
      [
        'correct',
        'The amount of salt stays constant, so $C_1V_1=C_2V_2$.',
        'Only water is added. The dissolved amount stays the same.',
      ],
      [
        'incorrect',
        'The final volume is $25.0+100.0=125.0\\,\\mathrm{mL}$.',
        'The stated total already includes the starting solution.',
      ],
      [
        'incorrect',
        '$C_2=0.600(25.0)/125.0=0.120\\,\\mathrm{M}$',
        'The arithmetic is consistent with the previous line, but the extra volume makes the answer too small.',
      ],
    ],
    mistakeCategory: 'Misread Question',
    mistakeTitle: 'Counting the Starting Volume Twice',
    evidence: 'The question says “to a total volume of 100.0 mL.” The calculation adds another 25.0 mL.',
    whyItHappened:
      'The total volume describes the reading after dilution. Adding the initial volume again spreads the same amount of solute across a larger volume than the one given.',
    howToFix:
      'Use $V_2=100.0\\,\\mathrm{mL}$. The final volume is four times the initial volume, so divide the original concentration by four.',
    takeaway: 'Label each volume as initial, added or final before choosing the values for a dilution.',
    concepts: ['Dilution', 'Conservation of Solute', 'Molarity'],
    vocabulary: ['Solute', 'Solvent', 'Final volume'],
    solution: {
      analysis: 'No salt is added or removed. Moles of dissolved salt remain constant.',
      approach: 'Calculate the amount of salt and divide by the final volume in liters.',
      steps: [
        'The initial solution contains $0.600\\times0.0250=0.0150\\,\\mathrm{mol}$ of sodium chloride.',
        'The final volume is $100.0\\,\\mathrm{mL}=0.1000\\,\\mathrm{L}$.',
        'The concentration is $0.0150/0.1000=0.150\\,\\mathrm{mol/L}$.',
      ],
      final: '$0.150\\,\\mathrm{M}$',
      mistakes: 'Using milliliters directly in a moles-per-liter calculation introduces a factor of 1,000.',
      examAnswer:
        'Because the amount of solute is constant, $C_2=C_1V_1/V_2=0.600(25.0/100.0)=0.150\\,\\mathrm{M}$.',
      hints: [
        'What does the word “total” tell you about the second volume?',
        'By what factor did the solution volume increase?',
      ],
    },
  },
]
