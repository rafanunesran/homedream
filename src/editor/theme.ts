import type { Prefs } from '../model/types';

/**
 * Cores da planta em cada estilo de desenho. São fixas porque também vão para as imagens baixadas.
 * `mark` é só para o que a pessoa está mexendo; verde é da interface e das linhas de apoio.
 */
export interface Theme { ink: string; quiet: string; paper: string; room: string; grid: string; grid5: string; below: string; mark: string; mono?: { stroke: string; fill: string } }
export const THEMES: Record<Prefs['style'], Theme> = {
  cores: { ink: '#1d3a30', quiet: '#4c6157', paper: '#edede4', room: '#ffffff', grid: '#e2e3d8', grid5: '#d2d5c7', below: '#cfd3c5', mark: '#c8481a' },
  pb: { ink: '#111111', quiet: '#444444', paper: '#ffffff', room: '#ffffff', grid: '#eeeeee', grid5: '#dddddd', below: '#dddddd', mark: '#c8481a', mono: { stroke: '#333333', fill: '#ffffff' } },
  tecnico: { ink: '#ffffff', quiet: '#cfe0d8', paper: '#1f4a3a', room: '#1f4a3a', grid: '#2a5847', grid5: '#3a6a58', below: '#3a6a58', mark: '#ffb27a', mono: { stroke: '#dcebe3', fill: '#1f4a3a' } },
};
export const RED = '#a8322a';
