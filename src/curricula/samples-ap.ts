import type { Example } from './samples'

export const apSamples: Example[] = [
  {
    courseId: 'ap-chemistry',
    title: 'Chemical Equilibrium Shift',
    unit: 'Equilibrium',
    topic: 'Chemical Equilibrium',
    type: 'FRQ',
    difficulty: 3,
    objective:
      'Use a reaction quotient to predict a shift and distinguish a change in composition from a change in the equilibrium constant.',
    body: 'At a fixed temperature, a sealed vessel contains an equilibrium mixture of $\\mathrm{N_2O_4(g)}\\rightleftharpoons2\\mathrm{NO_2(g)}$. The volume is suddenly halved at the same temperature. Assume ideal gases.\n(a) Predict the direction of the shift. Justify your prediction using $Q_c$ and $K_c$.\n(b) Explain what happens to $K_c$.',
    myAnswer: '(a) Left. (b) The equilibrium constant gets smaller.',
    work: [
      [
        'correct',
        'When volume halves, both concentrations initially double.',
        'Each amount is unchanged at the instant of compression.',
      ],
      [
        'incorrect',
        '(a) It shifts left because the pressure increases.',
        'The direction is right, but the requested comparison of the reaction quotient and equilibrium constant is missing.',
      ],
      [
        'incorrect',
        '(b) There will be more reactant, so $K_c$ gets smaller.',
        'The shift changes the composition. The equilibrium constant stays fixed at this temperature.',
      ],
    ],
    mistakeCategory: 'Incomplete Explanation',
    mistakeTitle: 'A Correct Prediction Without the Comparison',
    evidence:
      'Part (a) asks for a comparison of $Q_c$ and $K_c$. Your response stops at the pressure change.',
    whyItHappened:
      'Pressure alone cannot explain which side is favored. In the quotient, the product concentration is squared. Doubling both concentrations makes the numerator four times larger and the denominator twice as large. Part (b) has a separate conceptual error. A change in composition changes $Q_c$, while $K_c$ depends on temperature.',
    howToFix:
      '(a) Immediately after compression, $Q_c=2K_c>K_c$. Net reaction to the left consumes $\\mathrm{NO_2}$ until the quotient falls back to $K_c$.\n(b) Temperature stays constant, so $K_c$ stays constant too.',
    takeaway:
      'Write the quotient first. Track the change in each concentration, including its exponent, before predicting the shift.',
    concepts: ['Chemical Equilibrium', 'Reaction Quotient', 'Equilibrium Constant'],
    vocabulary: ['Compression', 'Net reaction', 'Equilibrium composition'],
    solution: {
      analysis: 'Separate the instant of compression from the later return to equilibrium.',
      approach:
        'Start with the equilibrium expression, double the concentrations, then compare the resulting quotient with the original constant.',
      steps: [
        'Before compression, $Q_c=[\\mathrm{NO_2}]^2/[\\mathrm{N_2O_4}]=K_c$.',
        'At half the volume, the ratio changes by $2^2/2=2$. Therefore $Q_c=2K_c$.',
        'Part (a). Since $Q_c>K_c$, the reverse reaction predominates until equilibrium is restored.',
        'Part (b). The new composition satisfies the same $K_c$ because the temperature is unchanged.',
      ],
      final: '(a) The equilibrium shifts left.\n(b) $K_c$ stays the same.',
      mistakes:
        'A shift toward reactants describes the net reaction after compression. It does not determine the value of the equilibrium constant.',
      examAnswer:
        '(a) Compression doubles both concentrations. Since $Q_c=[\\mathrm{NO_2}]^2/[\\mathrm{N_2O_4}]$, the new quotient is twice its initial value. With $Q_c>K_c$, net reaction toward $\\mathrm{N_2O_4}$ lowers the quotient.\n(b) $K_c$ is unchanged because the temperature is constant.',
      hints: [
        'Which concentration has an exponent of 2 in the reaction quotient?',
        'If the numerator grows fourfold and the denominator doubles, how does the quotient change?',
      ],
    },
  },
  {
    courseId: 'ap-physics-1',
    title: 'Newton’s Second Law',
    unit: 'Force and motion',
    topic: 'Newton’s Second Law',
    type: 'FRQ',
    difficulty: 3,
    objective:
      'Use the relative motion of two surfaces to determine kinetic friction and the signed acceleration.',
    body: 'A $4.0\\,\\mathrm{kg}$ crate slides to the right on a stationary level floor. A rope pulls horizontally to the right with a force of $18\\,\\mathrm{N}$. Kinetic friction has magnitude $6.0\\,\\mathrm{N}$.\n(a) Describe the forces on the crate.\n(b) Find its acceleration, including direction.',
    myAnswer: '$6.0\\,\\mathrm{m/s^2}$ to the right',
    work: [
      [
        'correct',
        'The upward normal force balances the downward weight. I choose right as positive.',
        'The rope is horizontal and there is no vertical acceleration.',
      ],
      [
        'incorrect',
        'Both the pull and friction point to the right, so $F_x=18+6.0=24\\,\\mathrm{N}$.',
        'The crate slides right relative to the floor, so friction on the crate points left.',
      ],
      [
        'incorrect',
        '$a=24/4.0=6.0\\,\\mathrm{m/s^2}$ to the right.',
        'The division and units are consistent. The incorrect direction for friction has inflated the net force.',
      ],
    ],
    mistakeCategory: 'Incorrect Scientific Model',
    mistakeTitle: 'Friction Points the Other Way',
    evidence:
      'Your free-body description places friction in the same direction as the crate’s motion relative to the floor.',
    whyItHappened:
      'Kinetic friction on the crate opposes its sliding relative to the floor. Assigning it a positive sign adds 6.0 N where you needed to subtract 6.0 N. That doubles the net force in this example.',
    howToFix:
      'Draw the rope force rightward and friction leftward. The net force is $18-6.0=12\\,\\mathrm{N}$ to the right. Divide by $4.0\\,\\mathrm{kg}$ and check $\\mathrm{N/kg}=\\mathrm{m/s^2}$.',
    takeaway: 'Identify the object and the surface it slides against before choosing the friction arrow.',
    concepts: ['Free-Body Diagrams', 'Kinetic Friction', 'Newton’s Second Law'],
    vocabulary: ['Normal force', 'Net force', 'Acceleration'],
    solution: {
      analysis: 'There are four forces. Only the two horizontal forces affect the horizontal acceleration.',
      approach: 'Choose the crate as the system, draw each force on it, then take right as positive.',
      steps: [
        '(a) The floor pushes up and gravity pulls down. Their magnitudes are equal.',
        'The rope pulls right. The floor exerts kinetic friction to the left, opposing the relative sliding.',
        '(b) Apply $\\sum F_x=ma_x$. Then $a_x=(18-6.0)/4.0=3.0\\,\\mathrm{m/s^2}$. The positive sign gives the direction.',
      ],
      final:
        '(a) Weight down, normal force up, tension right and friction left.\n(b) $3.0\\,\\mathrm{m/s^2}$ to the right.',
      mistakes: 'The force the crate exerts on the floor is a different force acting on a different object.',
      examAnswer:
        '(a) Vertical forces balance. The rope pulls right with 18 N, and the floor exerts 6.0 N of kinetic friction to the left.\n(b) Taking right as positive, $a_x=\\sum F_x/m=12/4.0=3.0\\,\\mathrm{m/s^2}$ to the right.',
      hints: [
        'Which way is the crate sliding relative to the floor?',
        'With right positive, what sign should the horizontal force of the floor have?',
      ],
    },
  },
  {
    courseId: 'ap-biology',
    title: 'Cellular Respiration',
    unit: 'Cellular energetics',
    topic: 'Cellular Respiration',
    type: 'MCQ',
    difficulty: 3,
    objective: 'Relate oxygen availability to electron transport, proton pumping and ATP synthesis.',
    body: 'Isolated mitochondria receive a steady supply of substrates, ADP and inorganic phosphate. Oxygen is then depleted. Which change best explains the resulting decrease in ATP production by oxidative phosphorylation?',
    options: [
      'A. Oxygen can no longer supply phosphate directly to ADP.',
      'B. Electron transport slows, reducing proton pumping and the gradient that drives ATP synthase.',
      'C. The mitochondrial matrix runs out of enzymes for glycolysis.',
      'D. The inner membrane immediately becomes freely permeable to protons.',
    ],
    myAnswer: 'A',
    work: [
      [
        'correct',
        'Oxygen is needed to keep oxidative phosphorylation going.',
        'Oxygen accepts electrons at the end of the electron transport chain.',
      ],
      [
        'incorrect',
        'Oxygen must give ADP the extra phosphate, so I choose A.',
        'Inorganic phosphate supplies the phosphate group. Oxygen accepts electrons.',
      ],
    ],
    mistakeCategory: 'Conceptual Error',
    mistakeTitle: 'Two Different Roles in ATP Production',
    evidence:
      'Choice A gives oxygen the job of supplying phosphate, even though the question lists inorganic phosphate separately.',
    whyItHappened:
      'The chain uses oxygen as its final electron acceptor. Without oxygen, electron flow and proton pumping slow. The proton gradient weakens, leaving less energy for ATP synthase.',
    howToFix:
      'Trace the sequence from oxygen to electron flow, proton pumping, then ATP synthesis. Choice B connects each of those events.',
    takeaway: 'For a change in ATP output, trace the energy source and the source of phosphate separately.',
    concepts: ['Electron Transport', 'Proton Gradient', 'Oxidative Phosphorylation'],
    vocabulary: ['Terminal electron acceptor', 'ATP synthase', 'Inorganic phosphate'],
    solution: {
      analysis: 'The question asks how oxygen depletion affects ATP synthesis in mitochondria.',
      approach: 'Follow the causal chain and check the site of each proposed process.',
      steps: [
        'Oxygen accepts electrons at the end of the chain. Less oxygen limits electron flow.',
        'Less energy is available to pump protons out of the matrix. The gradient weakens as protons flow back.',
        'ATP synthase has less energy available to combine ADP and inorganic phosphate. This supports B.',
      ],
      final: 'B. Reduced electron transport weakens the proton gradient.',
      mistakes:
        'A confuses the roles of oxygen and phosphate. C puts glycolysis in the mitochondrial matrix, although it occurs in the cytosol. D assumes a sudden membrane leak without evidence.',
      examAnswer:
        'B is supported because oxygen is the final electron acceptor. Limiting it slows electron transfer, decreasing the proton pumping needed to sustain ATP synthesis.',
      hints: [
        'What accepts electrons at the end of the electron transport chain?',
        'Which gradient powers ATP synthase?',
      ],
    },
  },
  {
    courseId: 'ap-calculus-bc',
    title: 'A Limit Without L’Hôpital’s Rule',
    unit: 'Limits',
    topic: 'Limits and Continuity',
    type: 'FRQ',
    difficulty: 3,
    objective: 'Justify a trigonometric limit using an identity and a standard limit in radians.',
    body: 'Evaluate $\\displaystyle\\lim_{x\\to0}\\frac{1-\\cos x}{x^2}$, with $x$ in radians. Justify your answer.',
    myAnswer: '$\\tfrac12$',
    work: [
      [
        'correct',
        'Let $u=x/2$. Then $1-\\cos x=2\\sin^2 u$.',
        'The half-angle identity is used correctly and $u$ approaches zero.',
      ],
      [
        'correct',
        'For $x\\ne0$, the quotient is $\\tfrac12(\\sin u/u)^2$.',
        'Since $x^2=4u^2$, the factor of one half is correct.',
      ],
      [
        'correct',
        'As $u\\to0$, $\\sin u/u\\to1$ in radians. So the limit is $\\tfrac12$.',
        'The standard limit and the limit laws justify the conclusion.',
      ],
    ],
    mistakeCategory: null,
    mistakeTitle: '',
    evidence: 'Your substitution turns the expression into a constant times the square of a standard limit.',
    whyItHappened:
      'The half-angle identity puts the same angle into both the sine and its denominator. Working with nonzero inputs near zero makes your division valid.',
    howToFix: 'Your solution is complete. You can verify the same result by multiplying by the conjugate.',
    takeaway:
      'When a trigonometric limit has a squared denominator, look for a squared sine in the numerator.',
    concepts: ['Half-Angle Identity', 'Standard Trigonometric Limit', 'Limit Laws'],
    vocabulary: ['Conjugate', 'Radians', 'Indeterminate form'],
    solution: {
      analysis: 'Direct substitution produces $0/0$. A second approach uses the conjugate of the numerator.',
      approach: 'Multiply the numerator and denominator by $1+\\cos x$ to produce $\\sin^2x$.',
      steps: [
        'Use $(1-\\cos x)(1+\\cos x)=\\sin^2 x$.',
        'Near zero, for $x\\ne0$, the expression equals $(\\sin x/x)^2/(1+\\cos x)$.',
        'The numerator tends to 1 and the denominator tends to 2, so the limit is $1/2$.',
      ],
      final: '$\\tfrac12$',
      mistakes:
        'Direct substitution gives an indeterminate form. A numerical estimate alone leaves the justification incomplete.',
      examAnswer:
        'By the half-angle identity, the quotient equals $\\frac12(\\sin(x/2)/(x/2))^2$ for $x\\ne0$. The standard sine limit in radians gives $1/2$.',
      hints: [
        'Can you express $1-\\cos x$ using $\\sin(x/2)$?',
        'If $u=x/2$, what is $x^2$ in terms of $u$?',
      ],
    },
  },
]
