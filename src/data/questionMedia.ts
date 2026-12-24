import { ImageChoiceOption } from '../types';
import cafeImg from '../assets/images/speaking_scene_cafe_1798039905969.jpg';
import officeImg from '../assets/images/speaking_scene_office_1798039907095.jpg';
import commuteImg from '../assets/images/speaking_scene_commute_1798039907032.jpg';
import hybridImg from '../assets/images/speaking_scene_hybrid_work_1798039907917.jpg';
import hotelImg from '../assets/images/listen_hotel_lobby_1798041218825.jpg';
import trainImg from '../assets/images/listen_train_platform_1798041220222.jpg';
import warehouseImg from '../assets/images/listen_warehouse_logistics_1798041221787.jpg';
import homeOfficeImg from '../assets/images/listen_home_office_1798041220778.jpg';
import seminarImg from '../assets/images/listen_auditorium_talk_1798041220815.jpg';
import parkLunchImg from '../assets/images/listen_park_lunch_1798041225697.jpg';

export const SCENE_IMAGES = {
  cafe: cafeImg,
  office: officeImg,
  commute: commuteImg,
  hybrid: hybridImg,
  hotel: hotelImg,
  train: trainImg,
  warehouse: warehouseImg,
  homeOffice: homeOfficeImg,
  seminar: seminarImg,
  parkLunch: parkLunchImg,
} as const;

export const TRAVEL_SERVICE_PHOTOS: ImageChoiceOption[] = [
  {
    id: 'A',
    label: 'Photo A',
    imageUrl: SCENE_IMAGES.hotel,
    alt: 'A receptionist handing a room keycard to a traveler with a suitcase at a hotel desk',
  },
  {
    id: 'B',
    label: 'Photo B',
    imageUrl: SCENE_IMAGES.train,
    alt: 'Commuters waiting calmly on a sunlit rail platform as a silver train arrives',
  },
  {
    id: 'C',
    label: 'Photo C',
    imageUrl: SCENE_IMAGES.cafe,
    alt: 'A smiling barista serving a hot latte over a bakery counter with croissants',
  },
  {
    id: 'D',
    label: 'Photo D',
    imageUrl: SCENE_IMAGES.parkLunch,
    alt: 'Two colleagues walking outdoors along a tree-lined park path with takeaway lunches',
  },
];

export const OPERATIONS_WORKPLACE_PHOTOS: ImageChoiceOption[] = [
  {
    id: 'A',
    label: 'Photo A',
    imageUrl: SCENE_IMAGES.warehouse,
    alt: 'Two logistics coordinators checking shipping boxes and a tablet in a bright warehouse',
  },
  {
    id: 'B',
    label: 'Photo B',
    imageUrl: SCENE_IMAGES.homeOffice,
    alt: 'An adult professional working on a laptop beside a sunlit window at a home desk',
  },
  {
    id: 'C',
    label: 'Photo C',
    imageUrl: SCENE_IMAGES.seminar,
    alt: 'A presenter speaking to a small group of professionals taking notes in a seminar room',
  },
  {
    id: 'D',
    label: 'Photo D',
    imageUrl: SCENE_IMAGES.commute,
    alt: 'Commuters walking past a glass station canopy and unlocking a blue city bicycle',
  },
];

export const MODERN_WORK_PHOTOS: ImageChoiceOption[] = [
  {
    id: 'A',
    label: 'Photo A',
    imageUrl: SCENE_IMAGES.office,
    alt: 'Four colleagues discussing notes around a wooden office conference table',
  },
  {
    id: 'B',
    label: 'Photo B',
    imageUrl: SCENE_IMAGES.hybrid,
    alt: 'A professional on a video call inside a glass booth while two colleagues chat nearby',
  },
  {
    id: 'C',
    label: 'Photo C',
    imageUrl: SCENE_IMAGES.homeOffice,
    alt: 'A quiet home workspace with a laptop, notebook, tea mug, and houseplants by the window',
  },
  {
    id: 'D',
    label: 'Photo D',
    imageUrl: SCENE_IMAGES.parkLunch,
    alt: 'Two coworkers taking an outdoor walking lunch break in a sunny city park',
  },
];

export const URBAN_SERVICE_PHOTOS: ImageChoiceOption[] = [
  {
    id: 'A',
    label: 'Photo A',
    imageUrl: SCENE_IMAGES.commute,
    alt: 'Adult commuters outside a bright glass transit station unlocking a city bicycle',
  },
  {
    id: 'B',
    label: 'Photo B',
    imageUrl: SCENE_IMAGES.hotel,
    alt: 'Hotel front desk receptionist assisting an arriving business guest with luggage',
  },
  {
    id: 'C',
    label: 'Photo C',
    imageUrl: SCENE_IMAGES.office,
    alt: 'Four professionals collaborating around a wooden table with notebooks and laptops',
  },
  {
    id: 'D',
    label: 'Photo D',
    imageUrl: SCENE_IMAGES.warehouse,
    alt: 'Logistics staff inspecting packed inventory cartons with a tablet in a storage bay',
  },
];

export const TRAINING_FOCUS_PHOTOS: ImageChoiceOption[] = [
  {
    id: 'A',
    label: 'Photo A',
    imageUrl: SCENE_IMAGES.seminar,
    alt: 'A workshop facilitator addressing adult learners seated in a sunlit training hall',
  },
  {
    id: 'B',
    label: 'Photo B',
    imageUrl: SCENE_IMAGES.cafe,
    alt: 'A neighborhood cafe counter where a barista hands over a fresh espresso drink',
  },
  {
    id: 'C',
    label: 'Photo C',
    imageUrl: SCENE_IMAGES.train,
    alt: 'Passengers boarding a regional commuter train at an open railway platform',
  },
  {
    id: 'D',
    label: 'Photo D',
    imageUrl: SCENE_IMAGES.hybrid,
    alt: 'A worker inside a soundproof glass call booth adjacent to a casual office lounge',
  },
];
