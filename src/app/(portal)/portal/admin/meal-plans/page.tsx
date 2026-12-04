import type { Metadata } from 'next'
import { PortalLink as Link } from '@/components/portal/PortalLink'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { moment } from '@/lib/portal/format'
import { cleanContent } from '@/lib/portal/meals'
import { createMealPlan } from '@/lib/portal/actions/meals'
import { ActionForm, Submit } from '@/components/portal/forms'
import { Empty, Page, Panel, TextField } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Meal plan templates' }

export default async function MealPlanTemplates() {
  const [, { data: templates }] = await Promise.all([requireStaff(), getDb().from('meal_plans').select('id, title, content, updated_at').eq('is_template', true).order('title')])

  return (
    <Page label="Meal plans" title="Templates." lead="Build a plan once, then copy it to any client and adjust it there. Changing a client’s copy never changes the template.">
      <Panel title="New template">
        <ActionForm action={createMealPlan} className="grid items-start gap-x-8 sm:grid-cols-[minmax(0,1fr)_auto]">
          <TextField label="Title" name="title" required placeholder="Maintenance week" />
          <Submit pending="Creating" className="sm:mt-[14px]">
            Create template
          </Submit>
        </ActionForm>
      </Panel>

      <Panel title="Your templates" flush>
        {!templates?.length ? (
          <Empty>No templates yet.</Empty>
        ) : (
          <div className="blp-rows">
            {templates.map((t) => {
              const days = cleanContent(t.content).days
              const meals = days.reduce((n, d) => n + d.meals.length, 0)
              return (
                <Link key={t.id} href={`/portal/admin/meal-plans/${t.id}`} className="blp-row grid-cols-1">
                  <span className="blp-strong break-words">{t.title}</span>
                  <span className="blp-dim">
                    {days.length} day{days.length === 1 ? '' : 's'} · {meals} meal{meals === 1 ? '' : 's'} · updated {moment(t.updated_at)}
                  </span>
                </Link>
              )
            })}
          </div>
        )}
      </Panel>
    </Page>
  )
}
