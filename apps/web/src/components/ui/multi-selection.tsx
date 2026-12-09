import { Checkbox } from "./checkbox";

export function MultiSelection({
  legend,
  options,
  value,
  onChange,
  disabled,
  error,
  id,
}: {
  legend: string;
  options: readonly { slug: string; name: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  error?: string;
  id: string;
}) {
  return (
    <fieldset
      className="multi-selection"
      id={`${id}-group`}
      disabled={disabled}
      aria-describedby={`${id}-help`}
      aria-invalid={!!error}
    >
      <legend>{legend}</legend>
      <div className="selection-options">
        {options.map((option) => (
          <div className="selection-option" key={option.slug}>
            <Checkbox
              id={`${id}-${option.slug}`}
              checked={value.includes(option.slug)}
              disabled={disabled}
              onCheckedChange={(checked) =>
                onChange(
                  checked === true
                    ? [...value, option.slug]
                    : value.filter((slug) => slug !== option.slug),
                )
              }
            />
            <label htmlFor={`${id}-${option.slug}`}>{option.name}</label>
          </div>
        ))}
      </div>
      <p
        id={`${id}-help`}
        className={error ? "error-text field-help" : "muted field-help"}
      >
        {error ??
          (id === "cities"
            ? "No cities selected means General."
            : "Choose at least one category.")}
      </p>
    </fieldset>
  );
}
