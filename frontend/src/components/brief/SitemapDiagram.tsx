import type { SitemapNode } from '@briefready/shared';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';

/**
 * The draft sitemap as a small tree (it stays readable at any width): pages the client named are drawn solid;
 * common pages they didn't mention are dashed and labelled "Not mentioned, confirm?". Dashed pages never count
 * as confirmed anywhere else.
 */
export function SitemapDiagram({ root, className }: { root: SitemapNode; className?: string }) {
  const { t } = useTranslation();
  return (
    <figure className={cx('grid justify-items-start', className)}>
      <figcaption className="sr-only">
        {t('sitemap.label')}:{' '}
        {t('sitemap.summary', {
          confirmed: countBy(root, 'confirmed'),
          suggested: countBy(root, 'suggested'),
        })}
      </figcaption>
      <Page node={root} />
      {root.children.length > 0 && (
        <ul className="ml-5 grid gap-2 border-l-[1.5px] border-border-strong/60 pt-2 pl-0">
          {root.children.map((child) => (
            <li
              key={child.id}
              className="flex items-center before:h-[1.5px] before:w-4 before:shrink-0 before:bg-border-strong/60 before:content-['']"
            >
              <Page node={child} />
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

function Page({ node }: { node: SitemapNode }) {
  const { t } = useTranslation();
  const confirmed = node.status === 'confirmed';
  return (
    <span
      className={cx(
        'inline-flex min-h-9 items-center gap-2 rounded-sm px-3 text-sm',
        confirmed
          ? 'bg-bg font-medium shadow-outline'
          : 'border-[1.5px] border-dashed border-border-strong text-text-muted',
      )}
    >
      {node.label}
      {!confirmed && <span className="text-xs text-text-subtle">{t('sitemap.notMentioned')}</span>}
    </span>
  );
}

function countBy(node: SitemapNode, status: SitemapNode['status']): number {
  return (
    (node.status === status ? 1 : 0) +
    node.children.reduce((sum, child) => sum + countBy(child, status), 0)
  );
}
