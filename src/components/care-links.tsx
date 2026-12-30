import { Icon } from "./icons";

/** Official Ontario pages, as listed in the master plan. */
export function CareLinks({ inline = false }: { inline?: boolean }) {
  return (
    <ul className={inline ? "flex flex-wrap gap-x-7" : undefined}>
      <li>
        <a className="link-action" href="https://www.ontario.ca/page/your-health">
          Health811 <Icon name="external" className="size-4" />
        </a>
      </li>
      <li>
        <a className="link-action" href="https://www.ontario.ca/page/emergency-rooms">
          Emergency care <Icon name="external" className="size-4" />
        </a>
      </li>
    </ul>
  );
}
