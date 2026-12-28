"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Readout } from "@/components/ui/readout"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { emailFrequencies, languages } from "@/data/settings"

function SwitchField({
  name,
  label,
  description,
  defaultChecked,
  onChange,
}: {
  name: string
  label: string
  description: string
  defaultChecked?: boolean
  onChange: () => void
}) {
  return (
    <Field orientation="horizontal">
      <Switch name={name} defaultChecked={defaultChecked} onCheckedChange={onChange} />
      <FieldContent>
        <FieldLabel>{label}</FieldLabel>
        <FieldDescription>{description}</FieldDescription>
      </FieldContent>
    </Field>
  )
}

export function SettingsForm() {
  const [saved, setSaved] = useState(false)

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaved(true)
  }
  const changed = () => setSaved(false)

  return (
    <form onSubmit={save} className="mt-6">
      <FieldGroup>
        <SwitchField
          name="productUpdates"
          label="Product updates"
          description="News about features we ship."
          defaultChecked
          onChange={changed}
        />
        <SwitchField
          name="weeklyDigest"
          label="Weekly digest"
          description="A summary of your team's activity."
          onChange={changed}
        />
        <Field>
          <FieldLabel>Email frequency</FieldLabel>
          <RadioGroup name="frequency" defaultValue="Weekly" onValueChange={changed}>
            {emailFrequencies.map((frequency) => (
              <Label key={frequency} className="font-normal">
                <RadioGroupItem value={frequency} />
                {frequency}
              </Label>
            ))}
          </RadioGroup>
        </Field>
        <Field name="language">
          <FieldLabel>Language</FieldLabel>
          <Select items={[...languages]} defaultValue="English" onValueChange={changed}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {languages.map((language) => (
                <SelectItem key={language} value={language}>
                  {language}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div>
          <Button type="submit">Save settings</Button>
        </div>
        <Readout
          role="status"
          aria-label="Status"
          value={saved ? "Settings saved." : ""}
          render={<p />}
          className="text-sm"
        />
      </FieldGroup>
    </form>
  )
}
