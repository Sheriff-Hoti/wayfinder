"use client"

import { useState } from "react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Readout } from "@/components/ui/readout"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { activity, faqs, stats } from "@/data/dashboard"

const formats = {
  currency: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }),
  number: new Intl.NumberFormat("en-US"),
}

export function DashboardTabs() {
  const [reset, setReset] = useState(false)

  return (
    <Tabs defaultValue="overview" className="mt-6">
      <TabsList aria-label="Dashboard sections">
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
        <TabsTrigger value="faq">FAQ</TabsTrigger>
      </TabsList>

      <TabsContent value="overview" className="flex flex-col gap-6 pt-6">
        <ul className="grid gap-4 sm:grid-cols-3">
          {stats.map((stat) => {
            const value = formats[stat.format].format(reset ? 0 : stat.value)
            return (
              <li key={stat.label}>
                <Readout role="group" aria-label={stat.label} value={value} render={<Card size="sm" />}>
                  <CardHeader>
                    <CardDescription>{stat.label}</CardDescription>
                    <CardTitle className="text-2xl font-semibold">{value}</CardTitle>
                  </CardHeader>
                </Readout>
              </li>
            )
          })}
        </ul>
        <div className="flex items-center gap-4">
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="outline" />}>Reset statistics</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset all statistics?</AlertDialogTitle>
                <AlertDialogDescription>
                  Every number on the Overview tab goes back to zero. This can&apos;t be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  // Not in onOpenChange: an agent can close the dialog with any returnValue, without being asked.
                  onClick={() => setReset(true)}
                  data-agent-confirm="Resets every dashboard statistic to zero"
                >
                  Reset to zero
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Readout
            role="status"
            aria-label="Status"
            value={reset ? "Statistics reset." : ""}
            render={<p />}
            className="text-sm text-muted-foreground"
          />
        </div>
      </TabsContent>

      <TabsContent value="activity" className="pt-6">
        <Card className="py-0">
          <CardContent className="px-0">
            <ul className="divide-y">
              {activity.map((event) => (
                <li key={event.id} className="flex justify-between gap-4 px-5 py-3">
                  {event.text}
                  <span className="shrink-0 text-muted-foreground">{event.when}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="faq" className="pt-6">
        {/* The questions are h3s, so they need an h2 above them. */}
        <h2 className="sr-only">Frequently asked questions</h2>
        <Accordion>
          {faqs.map((faq) => (
            <AccordionItem key={faq.id} value={faq.id}>
              <AccordionTrigger>{faq.question}</AccordionTrigger>
              <AccordionContent>{faq.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </TabsContent>
    </Tabs>
  )
}
