import { StatutCommande, UserRole } from '../../core/models/foodexpress.models';

export interface OrderTransitionOption {
  nextStatus: StatutCommande;
  label: string;
  variant: 'primary' | 'secondary' | 'danger';
  recommendedFor: UserRole[];
}

export function getOrderTransitions(
  current: StatutCommande,
  activeRole: UserRole
): OrderTransitionOption[] {
  const all: OrderTransitionOption[] = [];

  switch (current) {
    case 'CREEE':
      all.push(
        {
          nextStatus: 'CONFIRMEE',
          label: 'Confirm Order',
          variant: 'primary',
          recommendedFor: ['RESTAURANT', 'OPERATIONS'],
        },
        {
          nextStatus: 'ANNULEE',
          label: 'Cancel Order',
          variant: 'danger',
          recommendedFor: ['CUSTOMER', 'RESTAURANT', 'OPERATIONS'],
        }
      );
      break;
    case 'CONFIRMEE':
      all.push(
        {
          nextStatus: 'EN_PREPARATION',
          label: 'Start Preparation',
          variant: 'primary',
          recommendedFor: ['RESTAURANT', 'OPERATIONS'],
        },
        {
          nextStatus: 'ANNULEE',
          label: 'Cancel Order',
          variant: 'danger',
          recommendedFor: ['CUSTOMER', 'RESTAURANT', 'OPERATIONS'],
        }
      );
      break;
    case 'EN_PREPARATION':
      all.push(
        {
          nextStatus: 'PRETE',
          label: 'Mark Ready',
          variant: 'primary',
          recommendedFor: ['RESTAURANT', 'OPERATIONS'],
        },
        {
          nextStatus: 'ANNULEE',
          label: 'Cancel Order',
          variant: 'danger',
          recommendedFor: ['OPERATIONS'],
        }
      );
      break;
    case 'PRETE':
      all.push({
        nextStatus: 'EN_LIVRAISON',
        label: 'Hand Off to Courier',
        variant: 'primary',
        recommendedFor: ['COURIER', 'RESTAURANT', 'OPERATIONS'],
      });
      break;
    case 'EN_LIVRAISON':
      all.push({
        nextStatus: 'LIVREE',
        label: 'Confirm Delivered',
        variant: 'primary',
        recommendedFor: ['COURIER', 'CUSTOMER', 'OPERATIONS'],
      });
      break;
    default:
      break;
  }

  if (activeRole === 'OPERATIONS') {
    return all;
  }
  const roleMatches = all.filter((opt) => opt.recommendedFor.includes(activeRole));
  return roleMatches;
}
