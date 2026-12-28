import type { Prefs } from '../model/types';

/** Cores da planta em cada estilo de desenho. São fixas porque também vão para as imagens baixadas. */
export interface Theme { ink: string; quiet: string; paper: string; room: string; grid: string; grid5: string; below: string; blue: string; mono?: { stroke: string; fill: string } }
export const THEMES: Record<Prefs['style'], Theme> = {
  cores: { ink: '#1b2733', quiet: '#465564', paper: '#f1f4f6', room: '#ffffff', grid: '#dce3e8', grid5: '#c5d0d8', below: '#c9d3da', blue: '#1f4fbf' },
  pb: { ink: '#111111', quiet: '#444444', paper: '#ffffff', room: '#ffffff', grid: '#eeeeee', grid5: '#dddddd', below: '#dddddd', blue: '#1f4fbf', mono: { stroke: '#333333', fill: '#ffffff' } },
  tecnico: { ink: '#ffffff', quiet: '#cfe0ff', paper: '#1c4587', room: '#1c4587', grid: '#295599', grid5: '#3b67ab', below: '#3b67ab', blue: '#ffd24d', mono: { stroke: '#dbe8ff', fill: '#1c4587' } },
};
export const RED = '#b3372f';
