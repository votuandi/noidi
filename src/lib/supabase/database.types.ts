// Sinh tự động bởi `npm run db:types` (supabase gen types typescript --local) — không sửa tay.
// CI so file này với DB dựng từ supabase/migrations; lệch thì chạy lại lệnh trên.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admin_user": {
                  Row: {
                    "granted_at": string,"note": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"note"?: string | null,"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"note"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"daily_activity": {
                  Row: {
                    "date": string,"lessons_done": number,"minutes": number,"sentences_shadowed": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "date": string,"lessons_done"?: number,"minutes"?: number,"sentences_shadowed"?: number,"user_id": string
                  }
                  Update: {
                    "date"?: string,"lessons_done"?: number,"minutes"?: number,"sentences_shadowed"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lesson": {
                  Row: {
                    "accent": string,"cefr": string,"created_at": string,"duration_ms": number,"id": string,"license": string,"media": NonNullable<Json>,"slug": string,"source": string,"status": string,"title": string,"topic": string,"updated_at": string,"version": number,"wpm": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accent": string,"cefr": string,"created_at"?: string,"duration_ms": number,"id"?: string,"license": string,"media": NonNullable<Json>,"slug": string,"source": string,"status"?: string,"title": string,"topic": string,"updated_at"?: string,"version"?: number,"wpm": number
                  }
                  Update: {
                    "accent"?: string,"cefr"?: string,"created_at"?: string,"duration_ms"?: number,"id"?: string,"license"?: string,"media"?: NonNullable<Json>,"slug"?: string,"source"?: string,"status"?: string,"title"?: string,"topic"?: string,"updated_at"?: string,"version"?: number,"wpm"?: number
                  }
                  Relationships: [
                    
                  ]
                },"lesson_content": {
                  Row: {
                    "created_at": string,"lesson_id": string,"payload": NonNullable<Json>,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"lesson_id": string,"payload": NonNullable<Json>,"version": number
                  }
                  Update: {
                    "created_at"?: string,"lesson_id"?: string,"payload"?: NonNullable<Json>,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_content_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lesson"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_progress": {
                  Row: {
                    "completed_at": string | null,"lesson_id": string,"listen_passes": number,"position_ms": number,"step": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"lesson_id": string,"listen_passes"?: number,"position_ms"?: number,"step": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"lesson_id"?: string,"listen_passes"?: number,"position_ms"?: number,"step"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_progress_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lesson"
      referencedColumns: ["id"]
    }
                  ]
                },"phoneme_stat": {
                  Row: {
                    "attempts": number,"avg_score": number,"phoneme": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"avg_score"?: number,"phoneme": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"avg_score"?: number,"phoneme"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profile": {
                  Row: {
                    "created_at": string,"daily_minutes": number | null,"goal": string | null,"listen_level": string | null,"reminder_time": string | null,"speak_level": string | null,"timezone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"daily_minutes"?: number | null,"goal"?: string | null,"listen_level"?: string | null,"reminder_time"?: string | null,"speak_level"?: string | null,"timezone"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"daily_minutes"?: number | null,"goal"?: string | null,"listen_level"?: string | null,"reminder_time"?: string | null,"speak_level"?: string | null,"timezone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"score_report": {
                  Row: {
                    "attempt_id": string,"created_at": string,"id": string,"note": string | null,"reason": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_id": string,"created_at"?: string,"id"?: string,"note"?: string | null,"reason": string,"user_id": string
                  }
                  Update: {
                    "attempt_id"?: string,"created_at"?: string,"id"?: string,"note"?: string | null,"reason"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "score_report_attempt_id_fkey"
      columns: ["attempt_id"]
isOneToOne: false
      referencedRelation: "speech_attempt"
      referencedColumns: ["id"]
    }
                  ]
                },"speech_attempt": {
                  Row: {
                    "accuracy": number | null,"audio_path": string | null,"completeness": number | null,"created_at": string,"fluency": number | null,"id": string,"lesson_id": string,"mode": string,"overall": number | null,"prosody": number | null,"raw": Json | null,"segment_id": string,"user_id": string,"words": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy"?: number | null,"audio_path"?: string | null,"completeness"?: number | null,"created_at"?: string,"fluency"?: number | null,"id"?: string,"lesson_id": string,"mode": string,"overall"?: number | null,"prosody"?: number | null,"raw"?: Json | null,"segment_id": string,"user_id": string,"words"?: Json | null
                  }
                  Update: {
                    "accuracy"?: number | null,"audio_path"?: string | null,"completeness"?: number | null,"created_at"?: string,"fluency"?: number | null,"id"?: string,"lesson_id"?: string,"mode"?: string,"overall"?: number | null,"prosody"?: number | null,"raw"?: Json | null,"segment_id"?: string,"user_id"?: string,"words"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "speech_attempt_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lesson"
      referencedColumns: ["id"]
    }
                  ]
                },"summary_attempt": {
                  Row: {
                    "created_at": string,"feedback": Json | null,"id": string,"lang": string,"lesson_id": string,"model": string | null,"rubric": Json | null,"score": number | null,"text": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feedback"?: Json | null,"id"?: string,"lang": string,"lesson_id": string,"model"?: string | null,"rubric"?: Json | null,"score"?: number | null,"text": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"feedback"?: Json | null,"id"?: string,"lang"?: string,"lesson_id"?: string,"model"?: string | null,"rubric"?: Json | null,"score"?: number | null,"text"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "summary_attempt_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lesson"
      referencedColumns: ["id"]
    }
                  ]
                },"test_attempt": {
                  Row: {
                    "answers": NonNullable<Json>,"created_at": string,"id": string,"lesson_id": string,"score": number,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers": NonNullable<Json>,"created_at"?: string,"id"?: string,"lesson_id": string,"score": number,"type": string,"user_id": string
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"lesson_id"?: string,"score"?: number,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "test_attempt_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lesson"
      referencedColumns: ["id"]
    }
                  ]
                },"vn_error_rule": {
                  Row: {
                    "drill_segment_ids": (string)[],"explain_vi": string,"id": string,"match": NonNullable<Json>,"tip_vi": string,"title_vi": string
                  }
                  ComputedFields: never
                  Insert: {
                    "drill_segment_ids"?: (string)[],"explain_vi": string,"id"?: string,"match": NonNullable<Json>,"tip_vi": string,"title_vi": string
                  }
                  Update: {
                    "drill_segment_ids"?: (string)[],"explain_vi"?: string,"id"?: string,"match"?: NonNullable<Json>,"tip_vi"?: string,"title_vi"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vocab_item": {
                  Row: {
                    "created_at": string,"due_at": string,"ease": number,"id": string,"interval_days": number,"lesson_id": string | null,"segment_id": string | null,"term": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"due_at"?: string,"ease"?: number,"id"?: string,"interval_days"?: number,"lesson_id"?: string | null,"segment_id"?: string | null,"term": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"due_at"?: string,"ease"?: number,"id"?: string,"interval_days"?: number,"lesson_id"?: string | null,"segment_id"?: string | null,"term"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vocab_item_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lesson"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
