import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireStaff } from '@/lib/portal/auth'
import { fileHref } from '@/lib/portal/audit'
import { UUID } from '@/lib/portal/form'
import { deleteMealPlan, saveAsTemplate } from '@/lib/portal/actions/meals'
import { Button } from '@/components/ui/button'
import { ConfirmSubmit } from '@/components/portal/forms'
import { MealPlanForm } from '@/components/portal/MealPlanForm'
import { Panel, TextLink } from '@/components/portal/ui'

export default async function ClientMealPlan({ params }: { params: { id: string; planId: string } }) {
  const { supabase } = await requireStaff()
  if (!UUID.test(params.planId)) notFound()
  const { data: plan } = await supabase.from('meal_plans').select('*').eq('id', params.planId).eq('client_id', params.id).maybeSingle()
  if (!plan) notFound()

  return (
    <>
      <Link href={`/portal/admin/clients/${params.id}/meal-plan`} className="bl-label inline-flex min-h-[44px] items-center gap-3 transition-colors duration-600 hover:text-offwhite">
        <span aria-hidden="true">&larr;</span>
        All meal plans
      </Link>
      <Panel title={plan.kind === 'pdf' ? 'PDF plan' : 'Plan'} action={plan.pdf_path ? <TextLink href={fileHref('documents', plan.pdf_path)} external>Open the PDF</TextLink> : undefined}>
        <MealPlanForm plan={plan} />
      </Panel>
      <Panel title="More">
        <div className="flex flex-wrap items-center gap-3">
          {plan.kind === 'structured' && (
            <form action={saveAsTemplate}>
              <input type="hidden" name="plan_id" value={plan.id} />
              <Button type="submit" variant="ghost" size="sm">
                Save a copy as a template
              </Button>
            </form>
          )}
          <form action={deleteMealPlan}>
            <input type="hidden" name="plan_id" value={plan.id} />
            <ConfirmSubmit confirm="Press again to delete">Delete this plan</ConfirmSubmit>
          </form>
        </div>
        <p className="blp-dim mt-3">Save your changes above before copying: a template is made from the last saved version.</p>
      </Panel>
    </>
  )
}
