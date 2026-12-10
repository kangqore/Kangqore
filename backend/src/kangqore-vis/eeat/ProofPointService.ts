export interface ProofPoint {
  kind: 'methodology' | 'security' | 'policy' | 'certification' | 'case-study';
  title: string;
  url: string;
  description?: string;
}

// The paths the site serves (frontend/src/routes/publicRoutes.jsx).
const PROOF_POINTS: ProofPoint[] = [
  { kind: 'policy', title: 'Privacy Policy', url: '/privacy' },
  { kind: 'policy', title: 'Terms & Conditions', url: '/terms' },
  { kind: 'policy', title: 'Cookie Policy', url: '/cookies' },
  { kind: 'policy', title: 'Accessibility Statement', url: '/accessibility' },
];

export class ProofPointService {
  static list(): ProofPoint[] {
    return [...PROOF_POINTS];
  }

  static register(p: ProofPoint): void {
    PROOF_POINTS.push(p);
  }
}
