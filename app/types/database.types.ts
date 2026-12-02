export type Json
  = | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[]

export type Database = {
  public: {
    Tables: {
      profesores: {
        Row: {
          id: string
          nombre: string
          email: string
          creado_en: string
        }
        Insert: {
          id: string
          nombre: string
          email: string
          creado_en?: string
        }
        Update: {
          id?: string
          nombre?: string
          email?: string
          creado_en?: string
        }
        Relationships: []
      }
      asignaturas: {
        Row: {
          id: string
          profesor_id: string
          nombre: string
          creado_en: string
        }
        Insert: {
          id?: string
          profesor_id: string
          nombre: string
          creado_en?: string
        }
        Update: {
          id?: string
          profesor_id?: string
          nombre?: string
          creado_en?: string
        }
        Relationships: []
      }
      cursos: {
        Row: {
          id: string
          profesor_id: string
          nombre: string
          fecha_inicio: string
          fecha_fin: string
          creado_en: string
        }
        Insert: {
          id?: string
          profesor_id: string
          nombre: string
          fecha_inicio: string
          fecha_fin: string
          creado_en?: string
        }
        Update: {
          id?: string
          profesor_id?: string
          nombre?: string
          fecha_inicio?: string
          fecha_fin?: string
          creado_en?: string
        }
        Relationships: []
      }
      dias_no_lectivos: {
        Row: {
          id: string
          curso_id: string
          nombre: string | null
          fecha_inicio: string
          fecha_fin: string
          creado_en: string
        }
        Insert: {
          id?: string
          curso_id: string
          nombre?: string | null
          fecha_inicio: string
          fecha_fin: string
          creado_en?: string
        }
        Update: {
          id?: string
          curso_id?: string
          nombre?: string | null
          fecha_inicio?: string
          fecha_fin?: string
          creado_en?: string
        }
        Relationships: []
      }
      temas: {
        Row: {
          id: string
          asignatura_id: string
          nombre: string
          orden: number
          creado_en: string
        }
        Insert: {
          id?: string
          asignatura_id: string
          nombre: string
          orden?: number
          creado_en?: string
        }
        Update: {
          id?: string
          asignatura_id?: string
          nombre?: string
          orden?: number
          creado_en?: string
        }
        Relationships: []
      }
      subtemas: {
        Row: {
          id: string
          asignatura_id: string
          tema_id: string | null
          nombre: string
          tipo: Database['public']['Enums']['subtema_tipo']
          duracion_sesiones: number
          orden: number
          creado_en: string
        }
        Insert: {
          id?: string
          asignatura_id: string
          tema_id?: string | null
          nombre: string
          tipo?: Database['public']['Enums']['subtema_tipo']
          duracion_sesiones: number
          orden?: number
          creado_en?: string
        }
        Update: {
          id?: string
          asignatura_id?: string
          tema_id?: string | null
          nombre?: string
          tipo?: Database['public']['Enums']['subtema_tipo']
          duracion_sesiones?: number
          orden?: number
          creado_en?: string
        }
        Relationships: [
          {
            foreignKeyName: 'subtemas_tema_id_fkey'
            columns: ['tema_id']
            isOneToOne: false
            referencedRelation: 'temas'
            referencedColumns: ['id']
          }
        ]
      }
      grupos: {
        Row: {
          id: string
          profesor_id: string
          curso_id: string
          nombre: string
          color: string
          creado_en: string
        }
        Insert: {
          id?: string
          profesor_id: string
          curso_id: string
          nombre: string
          color?: string
          creado_en?: string
        }
        Update: {
          id?: string
          profesor_id?: string
          curso_id?: string
          nombre?: string
          color?: string
          creado_en?: string
        }
        Relationships: []
      }
      horarios_tipo: {
        Row: {
          id: string
          curso_id: string
          nombre: string
          creado_en: string
        }
        Insert: {
          id?: string
          curso_id: string
          nombre: string
          creado_en?: string
        }
        Update: {
          id?: string
          curso_id?: string
          nombre?: string
          creado_en?: string
        }
        Relationships: []
      }
      horario_tipo_vigencias: {
        Row: {
          id: string
          horario_tipo_id: string
          fecha_inicio: string
          fecha_fin: string
          creado_en: string
        }
        Insert: {
          id?: string
          horario_tipo_id: string
          fecha_inicio: string
          fecha_fin: string
          creado_en?: string
        }
        Update: {
          id?: string
          horario_tipo_id?: string
          fecha_inicio?: string
          fecha_fin?: string
          creado_en?: string
        }
        Relationships: []
      }
      grupo_asignaturas: {
        Row: {
          id: string
          grupo_id: string
          asignatura_id: string
          creado_en: string
        }
        Insert: {
          id?: string
          grupo_id: string
          asignatura_id: string
          creado_en?: string
        }
        Update: {
          id?: string
          grupo_id?: string
          asignatura_id?: string
          creado_en?: string
        }
        Relationships: [
          {
            foreignKeyName: 'grupo_asignaturas_grupo_id_fkey'
            columns: ['grupo_id']
            isOneToOne: false
            referencedRelation: 'grupos'
            referencedColumns: ['id']
          }
        ]
      }
      franjas_horarias: {
        Row: {
          id: string
          grupo_asignatura_id: string
          periodo_id: string
          dia_semana: Database['public']['Enums']['dia_semana']
          propia: boolean
          creado_en: string
        }
        Insert: {
          id?: string
          grupo_asignatura_id: string
          periodo_id: string
          dia_semana: Database['public']['Enums']['dia_semana']
          propia?: boolean
          creado_en?: string
        }
        Update: {
          id?: string
          grupo_asignatura_id?: string
          periodo_id?: string
          dia_semana?: Database['public']['Enums']['dia_semana']
          propia?: boolean
          creado_en?: string
        }
        Relationships: [
          {
            foreignKeyName: 'franjas_horarias_grupo_asignatura_id_fkey'
            columns: ['grupo_asignatura_id']
            isOneToOne: false
            referencedRelation: 'grupo_asignaturas'
            referencedColumns: ['id']
          }
        ]
      }
      sesiones: {
        Row: {
          id: string
          franja_horaria_id: string
          fecha: string
          estado: Database['public']['Enums']['estado_sesion']
          notas: string | null
          creado_en: string
        }
        Insert: {
          id?: string
          franja_horaria_id: string
          fecha: string
          estado?: Database['public']['Enums']['estado_sesion']
          notas?: string | null
          creado_en?: string
        }
        Update: {
          id?: string
          franja_horaria_id?: string
          fecha?: string
          estado?: Database['public']['Enums']['estado_sesion']
          notas?: string | null
          creado_en?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sesiones_franja_horaria_id_fkey'
            columns: ['franja_horaria_id']
            isOneToOne: false
            referencedRelation: 'franjas_horarias'
            referencedColumns: ['id']
          }
        ]
      }
      sesion_subtemas: {
        Row: {
          id: string
          sesion_id: string
          subtema_id: string
          fraccion: number
          creado_en: string
        }
        Insert: {
          id?: string
          sesion_id: string
          subtema_id: string
          fraccion?: number
          creado_en?: string
        }
        Update: {
          id?: string
          sesion_id?: string
          subtema_id?: string
          fraccion?: number
          creado_en?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sesion_subtemas_sesion_id_fkey'
            columns: ['sesion_id']
            isOneToOne: false
            referencedRelation: 'sesiones'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sesion_subtemas_subtema_id_fkey'
            columns: ['subtema_id']
            isOneToOne: false
            referencedRelation: 'subtemas'
            referencedColumns: ['id']
          }
        ]
      }
      periodos_horarios: {
        Row: {
          id: string
          horario_tipo_id: string
          hora_inicio: string
          hora_fin: string
          orden: number
          creado_en: string
        }
        Insert: {
          id?: string
          horario_tipo_id: string
          hora_inicio: string
          hora_fin: string
          orden?: number
          creado_en?: string
        }
        Update: {
          id?: string
          horario_tipo_id?: string
          hora_inicio?: string
          hora_fin?: string
          orden?: number
          creado_en?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      aplicar_recolocacion: {
        Args: { recolocaciones: Json, festivo?: Json }
        Returns: number
      }
      crear_curso: {
        Args: { p_datos: Json }
        Returns: string
      }
      guardar_curso: {
        Args: {
          p_curso_id: string
          p_nombre: string
          p_fecha_inicio: string
          p_fecha_fin: string
          p_festivos: Json
          p_horarios_tipo: Json
          p_vigencias: Json
          p_periodos: Json
          p_horario_tipo_ids_a_borrar: string[]
          p_vigencia_ids_a_borrar: string[]
          p_periodo_ids_a_borrar: string[]
          p_recolocaciones?: Json
        }
        Returns: undefined
      }
      guardar_grupo: {
        Args: {
          p_grupo_id: string
          p_curso_id: string
          p_nombre: string
          p_color: string
          p_grupo_asignaturas_nuevas: Json
          p_franjas: Json
          p_franja_ids_a_borrar: string[]
          p_grupo_asignatura_ids_a_borrar: string[]
          p_recolocaciones?: Json
        }
        Returns: undefined
      }
      guardar_temario: {
        Args: {
          p_asignatura_id: string
          p_nombre: string
          p_temas: Json
          p_subtemas: Json
          p_tema_ids_a_borrar: string[]
          p_subtema_ids_a_borrar: string[]
          p_recolocaciones?: Json
        }
        Returns: undefined
      }
    }
    Enums: {
      dia_semana: 'lunes' | 'martes' | 'miercoles' | 'jueves' | 'viernes' | 'sabado' | 'domingo'
      estado_sesion: 'propuesta' | 'confirmada' | 'cancelada' | 'impartida'
      subtema_tipo: 'contenido' | 'repaso' | 'examen' | 'exposicion_oral' | 'otro'
    }
    CompositeTypes: Record<string, never>
  }
}
